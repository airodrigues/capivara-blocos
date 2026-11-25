/**
 * `npm run cpu`: quanto tempo de CPU a conferencia de uma partida do Classico gasta, e quantas jogadas cabem no
 * limite do Worker (10 ms no plano gratis). Mede no Node; o Worker de verdade so se confere na publicacao.
 *
 *   npm run cpu
 *   npm run cpu -- --partidas 300 --conferidor enxuto
 *
 * O Worker recem-aberto refaz a partida a frio (a 1a chamada do conferidor no processo). Por isso o tempo frio e
 * medido de verdade: cada medida e um processo novo do Node (este mesmo arquivo com `--frio`), que so carrega o
 * conferidor e chama uma vez.
 * - Calibracao: o `refazerBanho` frio num Banho de umas 281 jogadas contra os 7 ms que ele gastou no Worker
 *   publicado (commit 8b2c6fb; o pior de 3 a 7 ms). O conferidor enxuto do Classico tem a mesma forma que ele.
 * - Limite local: min(3, 8 / razao) ms.
 * - Dois tetos: o do plano (custo quente por jogada das partidas longas e o frio de uma partida curta como custo
 *   fixo, `tetoDeJogadas`) e o da curva fria (o pior frio, em processos novos, de partidas de varios tamanhos).
 * A logica fica em src/robo/cpu.ts, com testes; aqui so se joga, mede e imprime.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ESTE = fileURLToPath(import.meta.url);
const GANCHO = new URL('./ts-gancho.mjs', import.meta.url).href;

type Tipo = 'banho' | 'replayBanho' | 'replay' | 'enxuto';
type Jogo = { seed: number; moves: { tray: number; col: number; row: number }[] };

// ---------- modo filho: so carrega o conferidor e mede a 1a chamada ----------
if (process.argv[2] === '--frio') {
  const [tipo, arquivo, chave] = process.argv.slice(3) as [Tipo, string, string];
  const jogo: Jogo = JSON.parse(readFileSync(arquivo, 'utf8'))[chave];
  let conferir: (seed: number, moves: Jogo['moves']) => unknown;
  if (tipo === 'banho') conferir = (await import('../servidor/src/conferir.ts')).refazerBanho;
  else if (tipo === 'enxuto') conferir = (await import('../servidor/src/conferirClassico.ts')).refazerClassico;
  else {
    const { replay } = await import('../src/core/game.ts');
    conferir = (s, m) => replay(s, m, tipo === 'replayBanho' ? 'banho' : 'classico');
  }
  const inicio = performance.now();
  conferir(jogo.seed, jogo.moves);
  console.log(String(performance.now() - inicio));
  process.exit(0);
}

const { medir, tetoDeJogadas } = await import('../src/robo/cpu.ts');
const { replay } = await import('../src/core/game.ts');
const { guloso, meioTermo } = await import('../src/robo/robos.ts');
const { jogarPartida, rodar } = await import('../src/robo/rodada.ts');
const { banhoSeed } = await import('../src/ui/banho.ts');

const REPETICOES = 5;
/** Processos novos por medida fria; fica o pior (ou o menor, na calibracao, que e o lado mais apertado). */
const PROCESSOS = 7;
/** O pior tempo do `refazerBanho` no Worker publicado (281 jogadas) e o do `replay` do Banho antes dele (209). */
const WORKER_BANHO_MS = 7;
const WORKER_REPLAY_MS = 17;
/** O limite local nunca passa de 3 ms (spec), nem do que vira uns 8 ms no Worker pela calibracao. */
const LIMITE_SPEC_MS = 3;
const ALVO_WORKER_MS = 8;

function lerArgs(args: string[]): { partidas: number; conferidor: 'replay' | 'enxuto' } {
  const out = { partidas: 1000, conferidor: 'replay' as 'replay' | 'enxuto' };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--partidas' && Number.isInteger(Number(args[i + 1])) && Number(args[i + 1]) > 0) out.partidas = Number(args[++i]);
    else if (args[i] === '--conferidor' && (args[i + 1] === 'replay' || args[i + 1] === 'enxuto')) out.conferidor = args[++i] as 'replay' | 'enxuto';
    else {
      console.error(`Opcao invalida: ${args[i]}. Use --partidas N e --conferidor replay|enxuto.`);
      process.exit(1);
    }
  }
  return out;
}

/** Um Banho jogado pelo guloso com o numero de jogadas mais perto de `alvo`, procurado em 400 dias. */
function banhoPerto(alvo: number): Jogo {
  let melhor: Jogo = { seed: 0, moves: [] };
  for (let d = 0; d < 400; d++) {
    const day = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
    const seed = banhoSeed(day);
    const p = jogarPartida(seed, guloso, { mode: 'banho' });
    if (Math.abs(p.jogadas - alvo) < Math.abs(melhor.moves.length - alvo)) melhor = { seed, moves: p.game.moves };
  }
  return melhor;
}

/** Os tempos frios de `chave` em `PROCESSOS` processos novos. */
function frios(tipo: Tipo, arquivo: string, chave: string): number[] {
  return Array.from({ length: PROCESSOS }, () =>
    Number(execFileSync(process.execPath, ['--import', GANCHO, ESTE, '--frio', tipo, arquivo, chave], { encoding: 'utf8' }).trim()),
  );
}

const ms = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const args = lerArgs(process.argv.slice(2));

// ---- as partidas ----
const conferir = args.conferidor === 'replay'
  ? (s: number, m: Jogo['moves']) => replay(s, m, 'classico')
  : (await import('../servidor/src/conferirClassico.ts')).refazerClassico;
const jogadas = [guloso, meioTermo(0.1)].flatMap((robo) => rodar(args.partidas, robo, { teto: 3000 }));
const partidas: Jogo[] = jogadas.map((p) => ({ seed: p.game.seed, moves: p.game.moves }));
const perto = (n: number) => partidas.reduce((a, b) => (Math.abs(b.moves.length - n) < Math.abs(a.moves.length - n) ? b : a));
const maior = partidas.reduce((a, b) => (b.moves.length > a.moves.length ? b : a));

// ---- as medidas frias, em processos novos ----
const pasta = mkdtempSync(join(tmpdir(), 'cpu-classico-'));
const arquivo = join(pasta, 'partidas.json');
const CURVA = [15, 150, 300, 600];
const salvas: Record<string, Jogo> = { banho: banhoPerto(281), banhoReplay: banhoPerto(209), maior };
for (const n of CURVA) salvas[`c${n}`] = perto(n);
writeFileSync(arquivo, JSON.stringify(salvas));

const banhoFrio = frios('banho', arquivo, 'banho');
const razao = WORKER_BANHO_MS / Math.min(...banhoFrio);
const replayBanhoFrio = Math.min(...frios('replayBanho', arquivo, 'banhoReplay'));
const limite = Math.min(LIMITE_SPEC_MS, ALVO_WORKER_MS / razao);
console.log(`Calibracao (frio em ${PROCESSOS} processos novos): refazerBanho em ${salvas.banho.moves.length} jogadas = ${ms(Math.min(...banhoFrio))} a ${ms(Math.max(...banhoFrio))} ms local; Worker ate ${WORKER_BANHO_MS} ms -> razao ${razao.toFixed(1)}x (pelo menor)`);
console.log(`  referencia: replay do Banho frio em ${salvas.banhoReplay.moves.length} jogadas = ${ms(replayBanhoFrio)} ms local; Worker ${WORKER_REPLAY_MS} ms em 209 -> ${(WORKER_REPLAY_MS / replayBanhoFrio).toFixed(1)}x`);
console.log(`Limite local: min(${LIMITE_SPEC_MS}, ${ALVO_WORKER_MS} / ${razao.toFixed(1)}) = ${ms(limite)} ms\n`);

const curva = [...CURVA.map((n) => `c${n}`), 'maior'].map((chave) => {
  const t = frios(args.conferidor, arquivo, chave);
  return { jogadas: salvas[chave].moves.length, min: Math.min(...t), max: Math.max(...t) };
});
console.log(`Curva fria do ${args.conferidor} (${PROCESSOS} processos novos por partida):`);
console.log('| jogadas | frio menor (ms) | frio pior (ms) | pior x razao (ms no Worker, estimado) |');
console.log('|---:|---:|---:|---:|');
for (const c of curva) console.log(`| ${c.jogadas} | ${ms(c.min)} | ${ms(c.max)} | ${(c.max * razao).toFixed(1)} |`);

/** O maior numero de jogadas cujo pior frio, interpolado na curva, fica no limite (em centenas, sem extrapolar). */
function tetoDaCurva(): number {
  if (curva[0].max > limite) return 0;
  for (let i = 1; i < curva.length; i++) {
    const a = curva[i - 1];
    const b = curva[i];
    if (b.max > limite) {
      const n = a.jogadas + ((limite - a.max) / (b.max - a.max)) * (b.jogadas - a.jogadas);
      return Math.floor(n / 100) * 100;
    }
  }
  return Math.floor(curva[curva.length - 1].jogadas / 100) * 100;
}

// ---- o quente, como o plano pede ----
const medidas = medir(partidas, conferir, REPETICOES);
const FAIXAS: [string, number, number][] = [['ate 50', 0, 50], ['51-100', 51, 100], ['101-200', 101, 200], ['201-400', 201, 400], ['mais de 400', 401, Infinity]];
console.log(`\nQuente: ${partidas.length} partidas (guloso e meio-termo 10%), ${REPETICOES} repeticoes depois da 1a`);
console.log('| jogadas | partidas | pior 1a chamada (ms) | pior quente (ms) | pior quente por jogada (ms) |');
console.log('|---|---:|---:|---:|---:|');
for (const [nome, de, ate] of FAIXAS) {
  const f = medidas.filter((m) => m.jogadas >= de && m.jogadas <= ate);
  if (f.length === 0) {
    console.log(`| ${nome} | 0 | - | - | - |`);
    continue;
  }
  const pior = (k: 'frioMs' | 'piorMs') => Math.max(...f.map((m) => m[k]));
  console.log(`| ${nome} | ${f.length} | ${ms(pior('frioMs'))} | ${ms(pior('piorMs'))} | ${ms(Math.max(...f.map((m) => m.piorMs / Math.max(1, m.jogadas))))} |`);
}

// o comeco da partida (bandejas ate 20, com trayFitsInSomeOrder) contra o resto
const longas = partidas.filter((p) => p.moves.length > 120);
let inicioPorJogada = 0;
let restoPorJogada = 0;
for (const p of longas) {
  const [prefixo] = medir([{ seed: p.seed, moves: p.moves.slice(0, 60) }], conferir, REPETICOES);
  const [inteira] = medir([p], conferir, REPETICOES);
  inicioPorJogada = Math.max(inicioPorJogada, prefixo.piorMs / 60);
  restoPorJogada = Math.max(restoPorJogada, Math.max(0, inteira.piorMs - prefixo.piorMs) / (p.moves.length - 60));
}
console.log(`Pior ms por jogada (quente, ${longas.length} partidas de mais de 120): 60 primeiras = ${ms(inicioPorJogada)}, seguintes = ${ms(restoPorJogada)}`);

const custoFixo = curva[0].max;
console.log(`\nMaior partida jogada: ${maior.moves.length} jogadas (no teto de 3000: ${jogadas.filter((p) => p.bateuTeto).length}; mais de 400: ${partidas.filter((p) => p.moves.length > 400).length} de ${partidas.length})`);
console.log(`Teto do plano (quente por jogada + custo fixo frio de ${ms(custoFixo)} ms em ${curva[0].jogadas} jogadas): ${tetoDeJogadas(medidas, limite, custoFixo)} jogadas`);
console.log(`Teto da curva fria (pior frio interpolado ate ${ms(limite)} ms): ${tetoDaCurva()} jogadas`);
