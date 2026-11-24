/**
 * `npm run medicao`: os cinco numeros do teste do M1, lidos da tabela `eventos` do D1.
 *
 *   npm run medicao                                  # D1 local (npm run servidor)
 *   npm run medicao -- --remote                      # D1 publicado (o ambiente publicado do wrangler.toml)
 *   npm run medicao -- --remote --env <nome>         # com outro ambiente do wrangler.toml
 *   npm run medicao -- --ignorar <codigo>,<codigo>   # tira aparelhos das contas (codigo em capivara-blocos.jogador)
 *
 * Roda direto no Node (que entende TypeScript); a conta fica em servidor/src/numeros.ts, com testes.
 */
import { execFileSync } from 'node:child_process';
import { cincoNumeros, type Linha, type Numero } from '../servidor/src/numeros.ts';

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

// partida_fim so serve para saber quem jogou (servidor/src/numeros.ts)
const NOMES = ['primeira_abertura', 'abertura', 'primeira_limpeza', 'sessao', 'partida_fim', 'banho_inicio', 'banho_fim', 'compartilhar'];
const sql = `SELECT jogador, nome, dados, dia FROM eventos WHERE nome IN (${NOMES.map((n) => `'${n}'`).join(', ')})`;
// o wrangler do projeto, chamado pelo Node e sem shell: assim o SQL chega inteiro como um argumento so
const wrangler = ['node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'capivara-blocos', '--config', 'servidor/wrangler.toml', '--json', '--command', sql];
wrangler.push(flag('--remote') ? '--remote' : '--local');
// no topo do wrangler.toml o D1 e o local (database_id "local"); o da conta esta no ambiente publicado
const env = value('--env') ?? (flag('--remote') ? 'publicado' : undefined);
if (env) wrangler.push('--env', env);

let saida: string;
try {
  saida = execFileSync(process.execPath, wrangler, { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
} catch (e) {
  console.error('Nao consegui ler o D1. O banco tem a tabela eventos? (npm run servidor:banco)');
  console.error((e as { stderr?: string }).stderr ?? e);
  process.exit(1);
}
const linhas = (JSON.parse(saida) as { results: Linha[] }[])[0]?.results ?? [];

// o dia de hoje em Brasilia (UTC-3), como o servidor
const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const ignorar = new Set((value('--ignorar') ?? '').split(',').filter(Boolean));
const n = cincoNumeros(linhas, hoje, ignorar);

const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(1).replace('.', ',')}%`);
const min = (v: number | null) => (v === null ? '—' : `${v.toFixed(1).replace('.', ',')} min`);
const VEREDITO = { seguir: 'seguir', ajustar: 'ajustar e testar de novo', repensar: 'repensar', 'sem dados': 'sem dados' };
const linha = (nome: string, num: Numero, texto: string) =>
  console.log(`${nome.padEnd(34)} ${texto.padStart(10)}   grupo ${String(num.grupo).padStart(4)}   ${VEREDITO[num.veredito]}`);

console.log(`Capivara Blocos: medição do M1 (${flag('--remote') ? 'D1 publicado' : 'D1 local'}, hoje ${hoje} em Brasília)\n`);
linha('Voltou no dia seguinte', n.diaSeguinte, pct(n.diaSeguinte.valor));
linha('Voltou no 7º dia', n.seteDias, pct(n.seteDias.valor));
linha('Duração média da sessão', n.sessaoMin, min(n.sessaoMin.valor));
linha('Primeira limpeza em até 30 s', n.limpeza30, pct(n.limpeza30.valor));
linha('Banho do Dia, entre quem voltou', n.banhoVoltou, pct(n.banhoVoltou.valor));

console.log('\nApoio');
console.log(`  jogadores com estreia: ${n.apoio.jogadores}`);
console.log(`  estrearam sem nenhuma jogada (fora das contas): ${n.apoio.semJogada}`);
console.log(`  sessão mediana: ${min(n.apoio.sessaoMedianaMin)}`);
console.log(`  concluiu o Banho, entre quem voltou: ${pct(n.apoio.banhoConcluidoVoltou)}`);
const share = Object.entries(n.apoio.compartilhar).map(([k, v]) => `${k} ${v}`);
console.log(`  compartilhar: ${share.length > 0 ? share.join(', ') : 'nenhum'}`);
console.log('\nQuem desliga "Dados de uso" para de mandar eventos e conta como quem não voltou (puxa a retenção para baixo).');
console.log(
  'Ficam fora: aparelhos de antes da medição (sem primeira_abertura), robôs robo-teste-' +
    (ignorar.size > 0 ? `, ${ignorar.size} código(s) de --ignorar` : '') +
    ` e ${n.apoio.semJogada} que estrearam sem nenhuma jogada (sem primeira_limpeza, partida_fim, banho_inicio nem sessão de mais de 60 s).`,
);
