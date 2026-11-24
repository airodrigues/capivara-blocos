/**
 * `npm run robo`: o robo de economia. Tres robos jogam o Classico no nucleo do jogo, em cinco versoes do gerador, e
 * depois simulam a semana de um testador (Banho do Dia, missoes e amigos repetidos) com as regras do jogo.
 *
 *   npm run robo
 *   npm run robo -- --partidas 500 --segundos 4 --por-dia 6 --testadores 100 --p 0.4
 *
 * A logica fica em src/robo/, com testes; aqui so se le os argumentos e se imprime.
 */
import { VERSOES, lerArgumentos } from '../src/robo/argumentos.ts';
import { aleatorio, guloso, meioTermo, type Robo } from '../src/robo/robos.ts';
import { resumir, rodar, CURTA } from '../src/robo/rodada.ts';
import { AMIGO_REPETIDO, resumirSemanas, simularSemana } from '../src/robo/semana.ts';

const lidos = lerArgumentos(process.argv.slice(2));
if ('erro' in lidos) {
  console.error(lidos.erro);
  process.exit(1);
}
const args = lidos;
const inicio = Date.now();

const ROBOS: { nome: string; robo: Robo }[] = [
  { nome: 'aleatorio', robo: aleatorio },
  { nome: `meio-termo (erra ${Math.round(args.p * 100)}%)`, robo: meioTermo(args.p) },
  { nome: 'guloso', robo: guloso },
];

const num = (n: number, casas = 0) => n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const pct = (f: number) => `${num(f * 100)}%`;

function tabela(cabecalho: string[], linhas: string[][]): string {
  const largura = cabecalho.map((h, i) => Math.max(h.length, ...linhas.map((l) => l[i].length)));
  const linha = (cols: string[]) => '| ' + cols.map((c, i) => (i === 0 ? c.padEnd(largura[i]) : c.padStart(largura[i]))).join(' | ') + ' |';
  const separador = '|' + largura.map((w, i) => (i === 0 ? '-'.repeat(w + 2) : '-'.repeat(w + 1) + ':')).join('|') + '|';
  return [linha(cabecalho), separador, ...linhas.map(linha)].join('\n');
}

console.log(`Robo de economia: ${num(args.partidas)} partidas por robo e por versao, ${num(args.segundos, 1)} s por jogada.\n`);

for (const { nome, robo } of ROBOS) {
  const linhas = VERSOES.map((versao) => {
    const r = resumir(rodar(args.partidas, robo, { rules: versao.regras }), args.segundos);
    return [
      versao.nome,
      `${num(r.jogadas.p10)} / ${num(r.jogadas.p50)} / ${num(r.jogadas.p90)}`,
      num(r.minutos.p50, 1),
      pct(r.curtas),
      num(r.laranjas, 1),
      num(r.amigos, 2),
      num(r.pontos.p50),
      num(r.noTeto),
    ];
  });
  console.log(`Robo ${nome}`);
  console.log(
    tabela(['versao do gerador', 'jogadas 10%/50%/90%', 'min (mediana)', `< ${CURTA} jogadas`, 'laranjas/partida', 'amigos/partida', 'pontos (mediana)', 'no teto'], linhas),
  );
  console.log('');
}

// uma data fixa: as missoes e o Banho saem da data, e assim a rodada da os mesmos numeros em qualquer dia
const opcoes = { dias: 7, porDia: args.porDia, inicio: '2026-12-01' };
console.log(`Semana de um testador (regras do jogo): ${num(args.testadores)} testadores, 7 dias, ${args.porDia} partidas do Classico por dia,`);
console.log(`o Banho do Dia (+20), as missoes (+10 cada) e o amigo repetido (+${AMIGO_REPETIDO}). Sem compra e sem anuncio.\n`);
const linhasSemana = ROBOS.slice(1).map(({ nome, robo }) => {
  const r = resumirSemanas(Array.from({ length: args.testadores }, (_, t) => simularSemana(t + 1, robo, opcoes)));
  const f = r.fontesPorDia;
  return [
    nome,
    num(r.porDia, 1),
    `${num(f.tabuleiro)} + ${num(f.banho)} + ${num(f.missoes)} + ${num(f.amigos)}`,
    ...r.marcos.map((m) => `${m.mediana === null ? 'nao chega' : `dia ${m.mediana}`} (${pct(m.chegam)})`),
  ];
});
console.log(tabela(['robo', 'laranjas/dia', 'tabuleiro + Banho + missoes + amigos', '150 (comum)', '400 (raro)', '1.100 (loja toda)'], linhasSemana));
console.log('\nNos marcos: o dia em que o testador mediano junta o valor, e entre parenteses quantos juntam em 7 dias.');
console.log(`\nLevou ${num((Date.now() - inicio) / 1000, 1)} s.`);
