/**
 * Os robos que jogam o Classico para o robo de economia (`npm run robo`). Sem DOM: so o nucleo.
 * Um robo olha a partida e devolve a jogada que faria, ou null quando nenhuma peca da bandeja cabe.
 */
import { SIZE, canPlace, fullLines, place, type Board } from '../core/board';
import type { Game, Move } from '../core/game';
import type { Shape } from '../core/pieces';
import type { Rng } from '../core/rng';

export type Robo = (game: Game, rng: Rng) => Move | null;

const NO_ORANGES: boolean[] = [];

/** Todas as jogadas validas agora, na ordem bandeja, linha, coluna. */
function jogadasValidas(game: Game): Move[] {
  const moves: Move[] = [];
  game.tray.forEach((piece, tray) => {
    if (!piece) return;
    for (let row = 0; row <= SIZE - piece.shape.height; row++) {
      for (let col = 0; col <= SIZE - piece.shape.width; col++) {
        if (canPlace(game.board, piece.shape, col, row)) moves.push({ tray, col, row });
      }
    }
  });
  return moves;
}

/** Qualquer jogada valida, sorteada. */
export const aleatorio: Robo = (game, rng) => {
  const moves = jogadasValidas(game);
  return moves.length === 0 ? null : moves[Math.floor(rng() * moves.length)];
};

/** Lados da peca encaixada em (col, row) que encostam em capivara ou na borda. */
function encostos(board: Board, shape: Shape, col: number, row: number): number {
  const mine = new Set(shape.cells.map(([dx, dy]) => (row + dy) * SIZE + col + dx));
  let n = 0;
  for (const [dx, dy] of shape.cells) {
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = col + dx + ax;
      const r = row + dy + ay;
      if (c < 0 || r < 0 || c >= SIZE || r >= SIZE) n++;
      else if (!mine.has(r * SIZE + c) && board[r][c] !== null) n++;
    }
  }
  return n;
}

/**
 * Olha so a jogada de agora: cada fileira ou coluna que ela fecha vale 100, cada lado que encosta em capivara ou na
 * borda vale 1, e um sorteio de 0 a 1 desempata. Nao planeja a bandeja inteira.
 */
export const guloso: Robo = (game, rng) => {
  let best: Move | null = null;
  let bestScore = -Infinity;
  for (const move of jogadasValidas(game)) {
    const shape = game.tray[move.tray]!.shape;
    const lines = fullLines(place(game.board, shape, move.col, move.row, 0, NO_ORANGES));
    const score = 100 * (lines.rows.length + lines.cols.length) + encostos(game.board, shape, move.col, move.row) + rng();
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  return best;
};

/**
 * O guloso que, com chance `p`, faz uma jogada sorteada: um jogador que pensa mas erra. Com `p` 0 ou 1 o sorteio da
 * chance nao acontece, entao ele joga exatamente como o guloso ou como o aleatorio.
 */
export function meioTermo(p: number): Robo {
  return (game, rng) => {
    const erra = p >= 1 || (p > 0 && rng() < p);
    return erra ? aleatorio(game, rng) : guloso(game, rng);
  };
}
