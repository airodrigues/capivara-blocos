import { createBoard, type Board } from './board';
import type { GameSnapshot, Move } from './game';
import { shapeById } from './pieces';

/** A jogada que a partida de estreia ensina: a linha de 3 fecha a linha 6. */
export const TUTORIAL_MOVE: Move = { tray: 1, col: 5, row: 6 };

/**
 * Estado inicial da partida de estreia: uma linha quase cheia, algumas capivaras acima dela
 * e uma unica peca na bandeja. Fechar a linha mostra a regra: a linha some e o resto fica onde esta.
 * Depois dessa jogada a partida segue normalmente, com o gerador a partir de `seed`.
 * (Uma partida assim nao pode ser refeita com `replay`, porque nao comeca do tabuleiro vazio.)
 * A linha traz uma laranjinha, a primeira que o jogador ganha. Com `orange` falso ela nao vem: e a estreia revista
 * pelo painel "Como jogar", que nao pode render uma laranjinha a cada vez.
 */
export function tutorialSnapshot(seed: number, orange = true): GameSnapshot {
  const board: Board = createBoard();
  const row = TUTORIAL_MOVE.row;
  const tones = [0, 0, 3, 3, 3];
  tones.forEach((tone, col) => {
    board[row][col] = { tone, orange: orange && col === 2, visual: null, friend: null };
  });
  // capivaras acima da linha: elas ficam paradas quando a linha some
  board[row - 1][1] = { tone: 2, orange: false, visual: null, friend: null };
  board[row - 1][2] = { tone: 2, orange: false, visual: null, friend: null };
  board[row - 2][2] = { tone: 2, orange: false, visual: null, friend: null };

  return {
    seed,
    rngState: seed >>> 0,
    board,
    tray: [null, { shape: shapeById('linha3-h'), tone: 1, oranges: [false, false, false], visuals: [null, null, null], friends: [null, null, null] }, null],
    score: 0,
    combo: 0,
    dry: 0,
    oranges: 0,
    trayNumber: 1,
    over: false,
    moves: [],
  };
}
