import { describe, expect, test } from 'vitest';
import { SIZE, createBoard, occupancy, type Board } from '../../src/core/board';
import { Game, replay, type Move } from '../../src/core/game';
import { createRng } from '../../src/core/rng';
import { nextTray } from '../../src/core/spawner';
import { aleatorio, guloso, meioTermo, type Robo } from '../../src/robo/robos';
import { jogarPartida } from '../../src/robo/rodada';
import { refazerClassico, sortearFormas, tabuleiroDe } from '../../servidor/src/conferirClassico';

/** O que a reexecucao completa (`replay`) diz das jogadas: pontos e fim, ou null quando alguma jogada e invalida. */
function completa(seed: number, moves: Move[]): { score: number; over: boolean } | null {
  try {
    const g = replay(seed, moves, 'classico');
    return { score: g.score, over: g.over };
  } catch {
    return null;
  }
}

/** Um tabuleiro com cada casa ocupada com chance `occ`. */
function tabuleiroAleatorio(rng: () => number, occ: number): Board {
  const board = createBoard();
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (rng() < occ) board[r][c] = { tone: 0, orange: false, visual: null, friend: null };
  return board;
}

describe('sortearFormas: o mesmo sorteio de nextTray, gastando o gerador igual', () => {
  test('2.000 tabuleiros aleatorios, nas bandejas 1, 20, 21 e 80', () => {
    const rng = createRng(2026);
    let fallbacks = 0;
    for (let i = 0; i < 2000; i++) {
      const occ = (i % 20) * 0.05; // de 0 a 0,95
      const board = tabuleiroAleatorio(rng, occ);
      const trayNumber = [1, 20, 21, 80][i % 4];
      const seed = Math.floor(rng() * 2 ** 32);
      const a = createRng(seed);
      const b = createRng(seed);
      const esperado = nextTray(board, a, trayNumber).map((p) => p.shape.id);
      const obtido = sortearFormas(tabuleiroDe(board), b, trayNumber).map((s) => s.id);
      expect(obtido).toEqual(esperado);
      expect(b.state()).toBe(a.state());
      if (esperado.every((id) => id === 'um')) fallbacks++;
    }
    expect(fallbacks).toBeGreaterThan(0);
  });
});

const ROBOS: [string, Robo][] = [['guloso', guloso], ['meio-termo', meioTermo(0.1)], ['aleatorio', aleatorio]];
const lista = ROBOS.flatMap(([, robo]) =>
  Array.from({ length: 100 }, (_, i) => {
    const p = jogarPartida((i + 1) * 104729, robo);
    return { seed: p.game.seed, moves: p.game.moves, score: p.game.score };
  }),
);

describe('refazerClassico: o conferidor enxuto da o mesmo que a reexecucao completa', () => {
  test('a amostra tem partidas longas e bandejas sorteadas com o tabuleiro acima de 50%', () => {
    expect(lista.length).toBe(300);
    expect(lista.filter((p) => p.moves.length > 60).length).toBeGreaterThan(20);
    let cheias = 0;
    for (const p of lista) {
      const g = new Game(p.seed);
      for (const m of p.moves) if (g.play(m.tray, m.col, m.row)?.newTray && occupancy(g.board) > 0.5) cheias++;
    }
    expect(cheias).toBeGreaterThan(0);
  });

  test('as partidas inteiras: mesmos pontos, e acabadas', () => {
    for (const p of lista) expect(refazerClassico(p.seed, p.moves)).toEqual({ score: p.score, over: true });
  });

  test('os pedacos de partida: mesmos pontos e mesmo fim', () => {
    for (const p of lista) {
      for (const n of [0, 1, 2, 3, Math.floor(p.moves.length / 2), p.moves.length - 1]) {
        const moves = p.moves.slice(0, Math.max(0, n));
        expect(refazerClassico(p.seed, moves)).toEqual(completa(p.seed, moves));
      }
    }
  });

  test('jogadas trocadas: recusa nos mesmos casos e, quando aceita, os mesmos pontos', () => {
    const rng = createRng(77);
    let recusas = 0;
    let aceitas = 0;
    for (const p of lista) {
      for (let k = 0; k < 6 && p.moves.length > 0; k++) {
        const moves = p.moves.map((m) => ({ ...m }));
        const i = Math.floor(rng() * moves.length);
        const campo = (['tray', 'col', 'row'] as const)[Math.floor(rng() * 3)];
        moves[i][campo] = Math.floor(rng() * (campo === 'tray' ? 3 : 10)) - (campo === 'tray' ? 0 : 1);
        const esperado = completa(p.seed, moves);
        expect(refazerClassico(p.seed, moves)).toEqual(esperado);
        if (esperado === null) recusas++;
        else aceitas++;
      }
    }
    expect(recusas).toBeGreaterThan(50);
    expect(aceitas).toBeGreaterThan(50);
  });

  test('jogada depois do fim, vaga ja usada, bandeja e casa fora do tabuleiro, numero quebrado: recusa', () => {
    const p = lista.find((x) => x.moves.length > 10)!;
    expect(refazerClassico(p.seed, [...p.moves, p.moves[0]])).toBeNull();
    expect(refazerClassico(p.seed, [p.moves[0], p.moves[0]])).toBeNull();
    for (const m of [
      { tray: 3, col: 0, row: 0 }, { tray: -1, col: 0, row: 0 }, { tray: 0, col: 8, row: 0 }, { tray: 0, col: 0, row: -1 },
      { tray: 0, col: 0, row: 8 }, { tray: 0.5, col: 0, row: 0 }, { tray: 0, col: 1.5, row: 0 }, { tray: 0, col: 0, row: 0.5 },
      { tray: 0, col: Number.NaN, row: 0 },
    ]) {
      expect(refazerClassico(p.seed, [m])).toBeNull();
    }
  });
});
