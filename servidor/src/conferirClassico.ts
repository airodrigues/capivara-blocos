/**
 * O conferidor do Classico no servidor (ranking): refaz as jogadas so com o que muda os pontos, para caber no limite
 * de CPU do Worker (10 ms no plano gratis). Da o mesmo que `replay(semente, jogadas, 'classico')` do nucleo, sem os
 * enfeites que so a tela usa (tons, laranjas, visuais, amigos, casas limpas).
 *
 * O tabuleiro e uma mascara de bits em duas metades de 32 bits: `lo` tem as fileiras 0 a 3, `hi` as fileiras 4 a 7,
 * e a casa (col, row) e o bit `(row % 4) * 8 + col` da sua metade. As mascaras de cada forma em cada posicao sao
 * calculadas uma vez, quando o modulo carrega.
 *
 * O sorteio das bandejas e o de `nextTray` com `DEFAULT_SPAWN_RULES`, e precisa gastar o gerador EXATAMENTE como
 * `drawTray` e `makePiece` (spawner.ts), porque as bandejas seguintes saem do mesmo gerador:
 *   - por bandeja, primeiro sai `rng() < 0.4`; se verdadeiro, calcula as formas que fecham fileira (sem gastar `rng`);
 *   - a ocupacao e medida uma vez, no comeco da bandeja: as formas de ate 3 casas pesam 2 com ela acima de 0,5;
 *   - cada tentativa, ate 60: 3 sorteios de forma (um `rng()` cada); havendo formas que fecham, mais 2 `rng()`, o
 *     lugar (x 3) e a forma (x quantidade); ate a bandeja 20 as 3 tem de caber em alguma ordem, contando as limpezas,
 *     e depois basta 1 caber;
 *   - aceita a bandeja, cada uma das 3 pecas gasta 1 `rng()` do tom, 1 por casa da laranja e, por casa sem laranja,
 *     1 do visual, mais 1 se ele for menor que `VISUAL_CHANCE`;
 *   - sem aceite em 60 tentativas, 3 formas `um`, com as mesmas pecas.
 * Os amigos tem sorteio proprio (`friendForTray`) e nao mudam pontos: ficam de fora.
 *
 * O teste `tests/servidor/conferirClassico.test.ts` compara o sorteio com `nextTray` (inclusive o estado do gerador
 * depois) em milhares de tabuleiros e a conferencia com `replay` em centenas de partidas dos robos.
 */
import type { Board } from '../../src/core/board';
import type { Move } from '../../src/core/game';
import { SHAPES, type Shape } from '../../src/core/pieces';
import { createRng, type Rng } from '../../src/core/rng';
import { EMPTY_BOARD_BONUS, moveScore, nextCombo } from '../../src/core/scoring';
import { DEFAULT_SPAWN_RULES, ORANGE_CHANCE, VISUAL_CHANCE, shapeWeight } from '../../src/core/spawner';

const SIZE = 8;
const MAX_ATTEMPTS = 60;
const N = SHAPES.length;
const ONE = SHAPES.findIndex((s) => s.id === 'um');

/** O tabuleiro do conferidor: as duas metades da mascara de casas ocupadas. */
export interface Tabuleiro {
  lo: number;
  hi: number;
}

// ---------- as mascaras de cada forma em cada posicao ----------
/** Indice `forma * 64 + row * 8 + col`: a mascara da forma com o canto em (col, row), se cabe nas bordas. */
const MASK_LO = new Int32Array(N * 64);
const MASK_HI = new Int32Array(N * 64);
const DENTRO = new Uint8Array(N * 64);
/** As posicoes dentro das bordas de cada forma, como pares (lo, hi) seguidos. */
const POSICOES: Int32Array[] = [];
for (let s = 0; s < N; s++) {
  const shape = SHAPES[s];
  const lista: number[] = [];
  for (let row = 0; row <= SIZE - shape.height; row++) {
    for (let col = 0; col <= SIZE - shape.width; col++) {
      let lo = 0;
      let hi = 0;
      for (const [dx, dy] of shape.cells) {
        const r = row + dy;
        const bit = 1 << ((r % 4) * 8 + col + dx);
        if (r < 4) lo |= bit;
        else hi |= bit;
      }
      const i = s * 64 + row * 8 + col;
      MASK_LO[i] = lo;
      MASK_HI[i] = hi;
      DENTRO[i] = 1;
      lista.push(lo, hi);
    }
  }
  POSICOES.push(Int32Array.from(lista));
}
/** Nenhuma forma tem mais que isto de casas numa mesma linha (a linha de 5). */
const MAX_NA_LINHA = Math.max(...SHAPES.map((s) => Math.max(s.width, s.height)));
const CASAS = SHAPES.map((s) => s.size);
/** Os pesos do sorteio de forma com o tabuleiro vazio (0) e cheio (1): os de `shapeWeight`. */
const PESOS = [0, 1].map((occ) => SHAPES.map((s) => shapeWeight(s, occ)));
const TOTAL = PESOS.map((p) => p.reduce((a, b) => a + b, 0));

function popcount(x: number): number {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/**
 * As fileiras cheias de uma metade, como mascara (cada fileira cheia vira o seu byte inteiro): depois dos tres `&`,
 * o bit 8k vale 1 so se os 8 bits do byte k valem 1.
 */
function fileirasCheias(x: number): number {
  let t = x & (x >>> 1);
  t &= t >>> 2;
  t &= t >>> 4;
  return Math.imul(t & 0x01010101, 0xff);
}

/** As colunas cheias, como 8 bits: o `&` dos 8 bytes. */
function colunasCheias(lo: number, hi: number): number {
  let c = lo & hi;
  c &= c >>> 16;
  c &= c >>> 8;
  return c & 0xff;
}

// `limpar` devolve por aqui, para nao criar objeto a cada chamada
let limpoLo = 0;
let limpoHi = 0;
let limpas = 0;

/** Esvazia as fileiras e colunas cheias. O tabuleiro fica em `limpoLo`/`limpoHi`, e quantas eram em `limpas`. */
function limpar(lo: number, hi: number): void {
  const cols = colunasCheias(lo, hi);
  const fLo = fileirasCheias(lo);
  const fHi = fileirasCheias(hi);
  limpas = popcount(cols) + (popcount(fLo) + popcount(fHi)) / 8;
  const mCols = Math.imul(cols, 0x01010101);
  limpoLo = lo & ~(fLo | mCols);
  limpoHi = hi & ~(fHi | mCols);
}

function cabeEmAlgumLugar(lo: number, hi: number, s: number): boolean {
  const p = POSICOES[s];
  for (let k = 0; k < p.length; k += 2) if ((lo & p[k]) === 0 && (hi & p[k + 1]) === 0) return true;
  return false;
}

/** `a` em alguma posicao e, no tabuleiro que fica (com as limpezas), `b` em algum lugar. */
function cabemNestaOrdem(lo: number, hi: number, a: number, b: number): boolean {
  const p = POSICOES[a];
  for (let k = 0; k < p.length; k += 2) {
    if ((lo & p[k]) !== 0 || (hi & p[k + 1]) !== 0) continue;
    limpar(lo | p[k], hi | p[k + 1]);
    if (cabeEmAlgumLugar(limpoLo, limpoHi, b)) return true;
  }
  return false;
}

function cabemAsDuas(lo: number, hi: number, a: number, b: number): boolean {
  return cabemNestaOrdem(lo, hi, a, b) || (a !== b && cabemNestaOrdem(lo, hi, b, a));
}

/** `a` em alguma posicao e, no tabuleiro que fica, `b` e `c` em alguma ordem. */
function primeiroEDepoisDuas(lo: number, hi: number, a: number, b: number, c: number): boolean {
  const p = POSICOES[a];
  for (let k = 0; k < p.length; k += 2) {
    if ((lo & p[k]) !== 0 || (hi & p[k + 1]) !== 0) continue;
    limpar(lo | p[k], hi | p[k + 1]);
    if (cabemAsDuas(limpoLo, limpoHi, b, c)) return true;
  }
  return false;
}

/**
 * `trayFitsInSomeOrder` com 3 formas: cabem todas em alguma ordem e posicao, contando as limpezas no caminho. A mesma
 * forma de novo como primeira da o mesmo resultado, entao nao se tenta duas vezes.
 */
function cabemEmAlgumaOrdem(lo: number, hi: number, a: number, b: number, c: number): boolean {
  return (
    primeiroEDepoisDuas(lo, hi, a, b, c) ||
    (b !== a && primeiroEDepoisDuas(lo, hi, b, a, c)) ||
    (c !== a && c !== b && primeiroEDepoisDuas(lo, hi, c, a, b))
  );
}

/**
 * Alguma fileira ou coluna tem no maximo `MAX_NA_LINHA` casas vazias. Se nenhuma tem, nenhuma forma fecha linha:
 * uma posicao so fecha a linha cobrindo todas as casas vazias dela.
 */
function algumaLinhaPerto(lo: number, hi: number): boolean {
  for (let k = 0; k < 32; k += 8) {
    if (8 - popcount((lo >>> k) & 0xff) <= MAX_NA_LINHA || 8 - popcount((hi >>> k) & 0xff) <= MAX_NA_LINHA) return true;
  }
  const coluna = 0x01010101;
  for (let c = 0; c < SIZE; c++) if (8 - popcount(lo & (coluna << c)) - popcount(hi & (coluna << c)) <= MAX_NA_LINHA) return true;
  return false;
}

/** `lineCompleters`: as formas (na ordem de `SHAPES`) que, em alguma posicao, fecham fileira ou coluna. */
function fecham(lo: number, hi: number): number[] {
  const out: number[] = [];
  if (!algumaLinhaPerto(lo, hi)) return out;
  for (let s = 0; s < N; s++) {
    const p = POSICOES[s];
    for (let k = 0; k < p.length; k += 2) {
      if ((lo & p[k]) !== 0 || (hi & p[k + 1]) !== 0) continue;
      const a = lo | p[k];
      const b = hi | p[k + 1];
      // coluna cheia: o `&` dos 8 bytes; fileira cheia: o bit 8k depois dos tres `&` (ver `fileirasCheias`)
      let c = a & b;
      c &= c >>> 16;
      c &= c >>> 8;
      let ta = a & (a >>> 1);
      ta &= ta >>> 2;
      ta &= ta >>> 4;
      let tb = b & (b >>> 1);
      tb &= tb >>> 2;
      tb &= tb >>> 4;
      if ((c & 0xff) !== 0 || ((ta | tb) & 0x01010101) !== 0) {
        out.push(s);
        break;
      }
    }
  }
  return out;
}

/** `pickShape`: a mesma conta de ponto flutuante, peso a peso. */
function sortearForma(rng: Rng, cheio: number): number {
  const pesos = PESOS[cheio];
  let roll = rng() * TOTAL[cheio];
  for (let i = 0; i < N; i++) {
    roll -= pesos[i];
    if (roll < 0) return i;
  }
  return N - 1;
}

/** O que `makePiece` gasta do gerador: o tom, a laranja de cada casa e o visual das casas sem laranja. */
function gastarPeca(rng: Rng, s: number): void {
  rng();
  const n = CASAS[s];
  let semLaranja = 0;
  for (let i = 0; i < n; i++) if (!(rng() < ORANGE_CHANCE)) semLaranja++;
  for (let i = 0; i < semLaranja; i++) if (rng() < VISUAL_CHANCE) rng();
}

function sortear(lo: number, hi: number, rng: Rng, trayNumber: number): number[] {
  const rules = DEFAULT_SPAWN_RULES;
  const cheio = (popcount(lo) + popcount(hi)) / (SIZE * SIZE) > rules.crowdedOccupancy ? 1 : 0;
  const completers = rng() < rules.lineCompleterChance ? fecham(lo, hi) : [];
  const garantida = trayNumber <= rules.guaranteedTrays;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const formas = [sortearForma(rng, cheio), sortearForma(rng, cheio), sortearForma(rng, cheio)];
    if (completers.length > 0) {
      const lugar = Math.floor(rng() * 3);
      formas[lugar] = completers[Math.floor(rng() * completers.length)];
    }
    const [a, b, c] = formas;
    const aceita = garantida
      ? cabemEmAlgumaOrdem(lo, hi, a, b, c)
      : cabeEmAlgumLugar(lo, hi, a) || cabeEmAlgumLugar(lo, hi, b) || cabeEmAlgumLugar(lo, hi, c);
    if (aceita) {
      for (const s of formas) gastarPeca(rng, s);
      return formas;
    }
  }
  // tabuleiro muito apertado: as tres pecas de 1 casa de `drawTray`
  for (let i = 0; i < 3; i++) gastarPeca(rng, ONE);
  return [ONE, ONE, ONE];
}

/** O tabuleiro do nucleo como mascara (usado pelos testes). */
export function tabuleiroDe(board: Board): Tabuleiro {
  let lo = 0;
  let hi = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] === null) continue;
      const bit = 1 << ((r % 4) * 8 + c);
      if (r < 4) lo |= bit;
      else hi |= bit;
    }
  }
  return { lo, hi };
}

/** As 3 formas que `nextTray` daria neste tabuleiro, com as regras padrao, gastando o `rng` do mesmo jeito. */
export function sortearFormas(t: Tabuleiro, rng: Rng, trayNumber: number): Shape[] {
  return sortear(t.lo, t.hi, rng, trayNumber).map((s) => SHAPES[s]);
}

/**
 * Refaz o Classico da semente com as jogadas, sem ajudas. Devolve os pontos e se a partida acabou, ou null quando
 * alguma jogada e invalida (vaga vazia ou bandeja fora de 0 a 2, casa fora do tabuleiro ou ocupada, numero quebrado,
 * jogada depois do fim). O fim e calculado uma vez, depois da ultima jogada: se a jogada seguinte e valida, a peca
 * dela cabia, entao a partida nao tinha acabado.
 */
export function refazerClassico(seed: number, moves: Move[]): { score: number; over: boolean } | null {
  const rng = createRng(seed);
  let lo = 0;
  let hi = 0;
  let trayNumber = 1;
  let tray = sortear(lo, hi, rng, trayNumber);
  let score = 0;
  let state = { combo: 0, dry: 0 };

  for (const { tray: t, col, row } of moves) {
    if (!Number.isInteger(t) || !Number.isInteger(col) || !Number.isInteger(row) || t < 0 || t > 2) return null;
    if (col < 0 || row < 0 || col >= SIZE || row >= SIZE) return null;
    const s = tray[t];
    if (s < 0) return null;
    const i = s * 64 + row * 8 + col;
    if (DENTRO[i] === 0 || (lo & MASK_LO[i]) !== 0 || (hi & MASK_HI[i]) !== 0) return null;

    limpar(lo | MASK_LO[i], hi | MASK_HI[i]);
    lo = limpoLo;
    hi = limpoHi;
    const lineCount = limpas;
    state = nextCombo(state, lineCount);
    score += moveScore(CASAS[s], lineCount, state.combo) + (lineCount > 0 && lo === 0 && hi === 0 ? EMPTY_BOARD_BONUS : 0);

    tray[t] = -1;
    if (tray[0] < 0 && tray[1] < 0 && tray[2] < 0) {
      trayNumber += 1;
      tray = sortear(lo, hi, rng, trayNumber);
    }
  }
  return { score, over: !tray.some((s) => s >= 0 && cabeEmAlgumLugar(lo, hi, s)) };
}
