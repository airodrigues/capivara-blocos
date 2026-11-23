import type { Shape } from './pieces';

export const SIZE = 8;

/**
 * Uma capivara no tabuleiro: tom de pelagem (0 a 3), se carrega uma laranja, qual visual do bando ela usa e
 * que amigo pega carona nela.
 * `visual` e o numero da vaga do bando (de 0 a 2), ou null para a capivara sem acessorio. O nucleo nao sabe que
 * acessorio esta em cada vaga: isso e escolha do jogador e fica na interface.
 * `friend` e o numero do amigo (de 0 a `FRIEND_COUNT` - 1, ver spawner.ts) ou null. Que bicho e cada numero, e se o
 * jogador ja tem esse amigo no album, tambem fica na interface.
 */
export type Cell = { tone: number; orange: boolean; visual: number | null; friend: number | null } | null;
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
  visual: number | null;
  friend: number | null;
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

/** Devolve um tabuleiro novo com a peca encaixada. `oranges`, `visuals` e `friends` seguem a ordem de `shape.cells`. */
export function place(
  board: Board, shape: Shape, col: number, row: number, tone: number, oranges: boolean[],
  visuals: (number | null)[] = [], friends: (number | null)[] = [],
): Board {
  if (!canPlace(board, shape, col, row)) throw new Error(`Encaixe invalido: ${shape.id} em (${col}, ${row})`);
  const next = board.map((r) => r.slice());
  shape.cells.forEach(([dx, dy], i) => {
    next[row + dy][col + dx] = { tone, orange: oranges[i] === true, visual: visuals[i] ?? null, friend: friends[i] ?? null };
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
        cleared.push({ col: c, row: r, orange: cell.orange, tone: cell.tone, visual: cell.visual, friend: cell.friend });
        next[r][c] = null;
      }
    }
  }
  return { board: next, cleared };
}

/**
 * As `count` fileiras ou colunas mais cheias do tabuleiro (as que o reviver limpa). No empate vem a fileira antes
 * da coluna e, entre iguais, a de menor numero. Linha vazia nao entra: limpar ela nao muda nada.
 */
export function fullestLines(board: Board, count: number): Lines {
  const all: { row: boolean; index: number; filled: number }[] = [];
  for (let r = 0; r < SIZE; r++) all.push({ row: true, index: r, filled: board[r].filter((c) => c !== null).length });
  for (let c = 0; c < SIZE; c++) all.push({ row: false, index: c, filled: board.filter((row) => row[c] !== null).length });
  // a ordenacao e estavel: entre iguais fica a ordem em que entraram (fileiras, depois colunas, de 0 a 7)
  const chosen = all.filter((line) => line.filled > 0).sort((a, b) => b.filled - a.filled).slice(0, Math.max(0, count));
  const pick = (row: boolean) => chosen.filter((line) => line.row === row).map((line) => line.index).sort((a, b) => a - b);
  return { rows: pick(true), cols: pick(false) };
}

/** Lado, em casas, da area que a chuveirada limpa. */
export const SHOWER_SIZE = 3;

/** Um quadrado de casas do tabuleiro: o canto de cima a esquerda e o lado. */
export interface Area {
  col: number;
  row: number;
  size: number;
}

/**
 * A area que a chuveirada limpa quando o jogador toca a casa (col, row): as 9 casas em volta dela. Na beira e no
 * canto a area e empurrada para dentro, para ter sempre 9 casas do tabuleiro. Casa que nao existe nao tem area.
 * A tela desenha a mira com esta mesma conta: o que acende e o que sai.
 */
export function showerArea(col: number, row: number): Area | null {
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || col >= SIZE || row >= SIZE) return null;
  const inside = (n: number) => Math.min(Math.max(n - (SHOWER_SIZE - 1) / 2, 0), SIZE - SHOWER_SIZE);
  return { col: inside(col), row: inside(row), size: SHOWER_SIZE };
}

/** Esvazia as casas de `area`. As capivaras que sairam vem em `cleared`, fileira por fileira. */
export function clearArea(board: Board, area: Area): { board: Board; cleared: ClearedCell[] } {
  const next = board.map((r) => r.slice());
  const cleared: ClearedCell[] = [];
  for (let r = Math.max(0, area.row); r < Math.min(SIZE, area.row + area.size); r++) {
    for (let c = Math.max(0, area.col); c < Math.min(SIZE, area.col + area.size); c++) {
      const cell = board[r][c];
      if (cell === null) continue;
      cleared.push({ col: c, row: r, orange: cell.orange, tone: cell.tone, visual: cell.visual, friend: cell.friend });
      next[r][c] = null;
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
