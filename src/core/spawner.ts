import { SIZE, canPlace, clearLines, fitsAnywhere, fullLines, occupancy, place, type Board } from './board';
import { SHAPES, shapeById, type Shape } from './pieces';
import type { Rng } from './rng';

export interface Piece {
  shape: Shape;
  /** Tom de pelagem, de 0 a 3. */
  tone: number;
  /** Uma marca por celula, na ordem de `shape.cells`. */
  oranges: boolean[];
  /** A vaga do bando que cada capivara usa (de 0 a `VISUAL_SLOTS` - 1) ou null, na ordem de `shape.cells`. */
  visuals: (number | null)[];
}

export const TONES = 4;
const ORANGE_CHANCE = 1 / 8;
/** O bando tem ate 3 visuais (acessorios); cada capivara sorteada usa o de uma das vagas. */
export const VISUAL_SLOTS = 3;
/** Parte das capivaras sem laranja que nasce com um visual do bando. */
export const VISUAL_CHANCE = 1 / 3;
const GUARANTEED_TRAYS = 10;
const CROWDED_OCCUPANCY = 0.6;
const SMALL_PIECE_MAX_CELLS = 3;
const LINE_COMPLETER_CHANCE = 0.25;
const MAX_ATTEMPTS = 60;

const NO_ORANGES: boolean[] = [];

function placeAndClear(board: Board, shape: Shape, col: number, row: number): Board {
  const placed = place(board, shape, col, row, 0, NO_ORANGES);
  const lines = fullLines(placed);
  return lines.rows.length + lines.cols.length > 0 ? clearLines(placed, lines).board : placed;
}

/** Verdadeiro se existe uma ordem e posicoes em que todas as formas cabem, contando as limpezas no caminho. */
export function trayFitsInSomeOrder(board: Board, shapes: Shape[]): boolean {
  if (shapes.length === 0) return true;
  const tried = new Set<string>();
  for (let i = 0; i < shapes.length; i++) {
    const shape = shapes[i];
    if (tried.has(shape.id)) continue;
    tried.add(shape.id);
    const rest = shapes.filter((_, j) => j !== i);
    for (let r = 0; r <= SIZE - shape.height; r++) {
      for (let c = 0; c <= SIZE - shape.width; c++) {
        if (canPlace(board, shape, c, r) && trayFitsInSomeOrder(placeAndClear(board, shape, c, r), rest)) return true;
      }
    }
  }
  return false;
}

/** Peso da forma no sorteio: pecas de 1 a 3 celulas pesam o dobro com o tabuleiro acima de 60%. */
export function shapeWeight(shape: Shape, occ: number): number {
  return shape.size <= SMALL_PIECE_MAX_CELLS && occ > CROWDED_OCCUPANCY ? 2 : 1;
}

/** Formas que, em alguma posicao, fecham pelo menos uma fileira ou coluna. */
export function lineCompleters(board: Board): Shape[] {
  return SHAPES.filter((shape) => {
    for (let r = 0; r <= SIZE - shape.height; r++) {
      for (let c = 0; c <= SIZE - shape.width; c++) {
        if (!canPlace(board, shape, c, r)) continue;
        const lines = fullLines(place(board, shape, c, r, 0, NO_ORANGES));
        if (lines.rows.length + lines.cols.length > 0) return true;
      }
    }
    return false;
  });
}

function pickShape(rng: Rng, occ: number): Shape {
  const weights = SHAPES.map((s) => shapeWeight(s, occ));
  let roll = rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < SHAPES.length; i++) {
    roll -= weights[i];
    if (roll < 0) return SHAPES[i];
  }
  return SHAPES[SHAPES.length - 1];
}

/**
 * O visual de uma capivara: quem carrega laranja nao usa (os dois ficam no topo da cabeca); das outras,
 * `VISUAL_CHANCE` usa o visual de uma vaga do bando, sorteada por capivara.
 */
export function pickVisual(orange: boolean, rng: Rng): number | null {
  if (orange || rng() >= VISUAL_CHANCE) return null;
  return Math.floor(rng() * VISUAL_SLOTS);
}

function makePiece(shape: Shape, rng: Rng): Piece {
  const tone = Math.floor(rng() * TONES);
  const oranges = shape.cells.map(() => rng() < ORANGE_CHANCE);
  const visuals = oranges.map((orange) => pickVisual(orange, rng));
  return { shape, tone, oranges, visuals };
}

/**
 * Sorteia a proxima bandeja de 3 pecas.
 * - Bandejas 1 a 10: as 3 cabem em alguma ordem.
 * - Da 11 em diante: pelo menos 1 cabe.
 * - Em 25% das bandejas, uma peca fecha uma fileira, quando isso e possivel.
 */
export function nextTray(board: Board, rng: Rng, trayNumber: number): Piece[] {
  const occ = occupancy(board);
  const completers = rng() < LINE_COMPLETER_CHANCE ? lineCompleters(board) : [];
  const acceptable = (shapes: Shape[]) =>
    trayNumber <= GUARANTEED_TRAYS ? trayFitsInSomeOrder(board, shapes) : shapes.some((s) => fitsAnywhere(board, s));

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const shapes = [pickShape(rng, occ), pickShape(rng, occ), pickShape(rng, occ)];
    if (completers.length > 0) {
      shapes[Math.floor(rng() * 3)] = completers[Math.floor(rng() * completers.length)];
    }
    if (acceptable(shapes)) return shapes.map((s) => makePiece(s, rng));
  }
  // Tabuleiro muito apertado: tres pecas de 1 celula sempre cabem, porque toda fileira tem ao menos 1 lugar livre.
  const one = shapeById('um');
  return [one, one, one].map((s) => makePiece(s, rng));
}
