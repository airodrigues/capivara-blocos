import type { Shape } from './pieces';

export const SIZE = 8;

/** Uma capivara no tabuleiro: tom de pelagem (0 a 3) e se carrega uma laranja. */
export type Cell = { tone: number; orange: boolean } | null;
/** Tabuleiro indexado por [linha][coluna]. */
export type Board = Cell[][];

export interface Lines {
  rows: number[];
  cols: number[];
}

export interface ClearedCell {
  col: number;
  row: number;
  orange: boolean;
  tone: number;
}

export function createBoard(): Board {
  return Array.from({ length: SIZE }, () => Array<Cell>(SIZE).fill(null));
}

export function canPlace(board: Board, shape: Shape, col: number, row: number): boolean {
  for (const [dx, dy] of shape.cells) {
    const c = col + dx;
    const r = row + dy;
    if (c < 0 || r < 0 || c >= SIZE || r >= SIZE) return false;
    if (board[r][c] !== null) return false;
  }
  return true;
}

/** Devolve um tabuleiro novo com a peca encaixada. `oranges` segue a ordem de `shape.cells`. */
export function place(board: Board, shape: Shape, col: number, row: number, tone: number, oranges: boolean[]): Board {
  if (!canPlace(board, shape, col, row)) throw new Error(`Encaixe invalido: ${shape.id} em (${col}, ${row})`);
  const next = board.map((r) => r.slice());
  shape.cells.forEach(([dx, dy], i) => {
    next[row + dy][col + dx] = { tone, orange: oranges[i] === true };
  });
  return next;
}

export function fullLines(board: Board): Lines {
  const rows: number[] = [];
  const cols: number[] = [];
  for (let r = 0; r < SIZE; r++) if (board[r].every((c) => c !== null)) rows.push(r);
  for (let c = 0; c < SIZE; c++) if (board.every((row) => row[c] !== null)) cols.push(c);
  return { rows, cols };
}

/** Esvazia as fileiras e colunas dadas. Cada celula aparece uma vez em `cleared`, mesmo no cruzamento. */
export function clearLines(board: Board, lines: Lines): { board: Board; cleared: ClearedCell[] } {
  const next = board.map((r) => r.slice());
  const cleared: ClearedCell[] = [];
  const rows = new Set(lines.rows);
  const cols = new Set(lines.cols);
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cell = board[r][c];
      if (cell !== null && (rows.has(r) || cols.has(c))) {
        cleared.push({ col: c, row: r, orange: cell.orange, tone: cell.tone });
        next[r][c] = null;
      }
    }
  }
  return { board: next, cleared };
}

export function fitsAnywhere(board: Board, shape: Shape): boolean {
  for (let r = 0; r <= SIZE - shape.height; r++) {
    for (let c = 0; c <= SIZE - shape.width; c++) {
      if (canPlace(board, shape, c, r)) return true;
    }
  }
  return false;
}

export function occupancy(board: Board): number {
  let n = 0;
  for (const row of board) for (const c of row) if (c !== null) n++;
  return n / (SIZE * SIZE);
}
