import { describe, expect, test } from 'vitest';
import { occupancy } from '../../src/core/board';
import { Game } from '../../src/core/game';
import { TUTORIAL_MOVE, tutorialSnapshot } from '../../src/core/tutorial';

const start = () => Game.restore(tutorialSnapshot(123));

describe('partida de estreia guiada', () => {
  test('comeca com uma unica peca na bandeja, na posicao do meio', () => {
    const g = start();
    expect(g.tray.map((p) => p !== null)).toEqual([false, true, false]);
    expect(g.over).toBe(false);
    expect(g.score).toBe(0);
  });

  test('a jogada guiada e valida e fecha exatamente uma linha', () => {
    const g = start();
    const result = g.play(TUTORIAL_MOVE.tray, TUTORIAL_MOVE.col, TUTORIAL_MOVE.row);
    expect(result).not.toBeNull();
    expect(result!.lines.rows).toHaveLength(1);
    expect(result!.lines.cols).toHaveLength(0);
    expect(result!.cleared).toHaveLength(8);
  });

  test('a jogada guiada rende a primeira laranjinha; revista pelo painel, nao rende mais', () => {
    const first = start();
    expect(first.play(TUTORIAL_MOVE.tray, TUTORIAL_MOVE.col, TUTORIAL_MOVE.row)!.orangesGained).toBe(1);
    const again = Game.restore(tutorialSnapshot(123, false));
    const result = again.play(TUTORIAL_MOVE.tray, TUTORIAL_MOVE.col, TUTORIAL_MOVE.row);
    expect(result!.cleared).toHaveLength(8);
    expect(result!.orangesGained).toBe(0);
    expect(again.oranges).toBe(0);
  });

  test('as capivaras de cima continuam no mesmo lugar depois da limpeza', () => {
    const g = start();
    const above: [number, number][] = [];
    g.board.forEach((row, r) => row.forEach((cell, c) => { if (cell && r < TUTORIAL_MOVE.row) above.push([r, c]); }));
    expect(above.length).toBeGreaterThanOrEqual(3);
    g.play(TUTORIAL_MOVE.tray, TUTORIAL_MOVE.col, TUTORIAL_MOVE.row);
    for (const [r, c] of above) expect(g.board[r][c], `linha ${r}, coluna ${c}`).not.toBeNull();
    expect(occupancy(g.board)).toBe(above.length / 64);
  });

  test('depois da jogada guiada chega uma bandeja normal de 3 pecas e a partida segue', () => {
    const g = start();
    const result = g.play(TUTORIAL_MOVE.tray, TUTORIAL_MOVE.col, TUTORIAL_MOVE.row);
    expect(result!.newTray).toBe(true);
    expect(g.tray.filter(Boolean)).toHaveLength(3);
    expect(g.over).toBe(false);
  });

  test('a linha limpa traz uma laranja, para o jogador ver a primeira laranjinha', () => {
    const g = start();
    const result = g.play(TUTORIAL_MOVE.tray, TUTORIAL_MOVE.col, TUTORIAL_MOVE.row);
    expect(result!.orangesGained).toBe(1);
  });
});
