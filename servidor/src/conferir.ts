/**
 * O conferidor do Banho do Dia no servidor: refaz as jogadas so com o que muda os pontos, para caber no limite de CPU
 * do Worker (10 ms no plano gratis). Da o mesmo que `replay(semente, jogadas, 'banho')` do nucleo, sem os enfeites
 * que so a tela usa (tons, laranjas, visuais, amigos, casas limpas):
 *   - o tabuleiro e uma fileira de 64 casas ocupadas ou nao;
 *   - depois de cada jogada, so as fileiras e colunas que a peca tocou podem ter fechado;
 *   - o fim da partida e calculado uma vez, depois da ultima jogada. Antes dela nao precisa: se a jogada seguinte e
 *     valida, a peca dela cabia, entao a partida nao tinha acabado.
 * As pecas vem de `dailyTray`, o mesmo sorteio do jogo. A conta dos pontos e a de `scoring.ts`.
 * O teste `tests/servidor/conferir.test.ts` compara com a reexecucao completa em centenas de partidas dos robos.
 */
import type { Move } from '../../src/core/game';
import type { Shape } from '../../src/core/pieces';
import { EMPTY_BOARD_BONUS, moveScore, nextCombo } from '../../src/core/scoring';
import { dailyTray } from '../../src/core/spawner';
import { banhoSeed, type BanhoResult } from '../../src/ui/banho';

const SIZE = 8;

function trayShapes(seed: number, trayNumber: number): (Shape | null)[] {
  return dailyTray(seed, trayNumber).map((p) => p.shape);
}

function fits(board: Uint8Array, shape: Shape, col: number, row: number): boolean {
  if (col < 0 || row < 0 || col + shape.width > SIZE || row + shape.height > SIZE) return false;
  for (const [dx, dy] of shape.cells) if (board[(row + dy) * SIZE + col + dx] !== 0) return false;
  return true;
}

function fitsAnywhere(board: Uint8Array, shape: Shape): boolean {
  for (let r = 0; r <= SIZE - shape.height; r++) for (let c = 0; c <= SIZE - shape.width; c++) if (fits(board, shape, c, r)) return true;
  return false;
}

const rowFull = (board: Uint8Array, r: number) => {
  for (let c = 0; c < SIZE; c++) if (board[r * SIZE + c] === 0) return false;
  return true;
};
const colFull = (board: Uint8Array, c: number) => {
  for (let r = 0; r < SIZE; r++) if (board[r * SIZE + c] === 0) return false;
  return true;
};

/**
 * Refaz o Banho da semente com as jogadas. Devolve os pontos e se a partida acabou, ou null quando alguma jogada e
 * invalida (bandeja vazia ou fora de 0 a 2, casa fora do tabuleiro ou ocupada, numero quebrado, jogada depois do fim).
 */
export function refazerBanho(seed: number, moves: Move[]): { score: number; over: boolean } | null {
  const board = new Uint8Array(SIZE * SIZE);
  let filled = 0;
  let trayNumber = 1;
  let tray = trayShapes(seed, trayNumber);
  let score = 0;
  let state = { combo: 0, dry: 0 };

  for (const { tray: t, col, row } of moves) {
    if (!Number.isInteger(t) || !Number.isInteger(col) || !Number.isInteger(row) || t < 0 || t > 2) return null;
    const shape = tray[t];
    if (!shape || !fits(board, shape, col, row)) return null;
    for (const [dx, dy] of shape.cells) board[(row + dy) * SIZE + col + dx] = 1;
    filled += shape.size;

    const rows: number[] = [];
    const cols: number[] = [];
    for (let r = row; r < row + shape.height; r++) if (rowFull(board, r)) rows.push(r);
    for (let c = col; c < col + shape.width; c++) if (colFull(board, c)) cols.push(c);
    for (const r of rows) for (let c = 0; c < SIZE; c++) board[r * SIZE + c] = 0;
    for (const c of cols) for (let r = 0; r < SIZE; r++) board[r * SIZE + c] = 0;
    const lineCount = rows.length + cols.length;
    if (lineCount > 0) {
      filled = 0;
      for (let i = 0; i < SIZE * SIZE; i++) filled += board[i];
    }

    state = nextCombo(state, lineCount);
    score += moveScore(shape.size, lineCount, state.combo) + (lineCount > 0 && filled === 0 ? EMPTY_BOARD_BONUS : 0);
    tray[t] = null;
    if (tray.every((s) => s === null)) {
      trayNumber += 1;
      tray = trayShapes(seed, trayNumber);
    }
  }
  return { score, over: !tray.some((s) => s !== null && fitsAnywhere(board, s)) };
}

/** O Banho enviado vale: semente do dia, jogadas validas ate o fim da partida e os pontos que elas dao. */
export function conferirBanho(result: BanhoResult): boolean {
  if (result.seed !== banhoSeed(result.day)) return false;
  const r = refazerBanho(result.seed, result.moves);
  return r !== null && r.over && r.score === result.score;
}
