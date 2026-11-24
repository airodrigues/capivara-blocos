import { describe, expect, test } from 'vitest';
import { Game, replay, type Move } from '../../src/core/game';
import { createRng } from '../../src/core/rng';
import { aleatorio, guloso, meioTermo, type Robo } from '../../src/robo/robos';
import { banhoSeed } from '../../src/ui/banho';
import { conferirBanho, refazerBanho } from '../../servidor/src/conferir';

/** O que a reexecucao completa (`replay`) diz das jogadas: pontos e fim, ou null quando alguma jogada e invalida. */
function completa(seed: number, moves: Move[]): { score: number; over: boolean } | null {
  try {
    const g = replay(seed, moves, 'banho');
    return { score: g.score, over: g.over };
  } catch {
    return null;
  }
}

const DIAS = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10));
const ROBOS: [string, Robo][] = [['guloso', guloso], ['meio-termo', meioTermo(0.1)], ['aleatorio', aleatorio]];

/** Partidas do Banho jogadas ate o fim pelos tres robos, em 40 dias; conta as jogadas com combo. */
function partidas() {
  const lista: { seed: number; moves: Move[]; score: number }[] = [];
  let combos = 0;
  for (const day of DIAS) {
    for (const [, robo] of ROBOS) {
      for (let s = 1; s <= 3; s++) {
        const g = new Game(banhoSeed(day), 'banho');
        const rng = createRng(s * 101);
        while (!g.over) {
          const m = robo(g, rng);
          const r = m && g.play(m.tray, m.col, m.row);
          if (!r) break;
          if (r.combo >= 2 && r.cleared.length > 0) combos++;
        }
        lista.push({ seed: g.seed, moves: g.moves, score: g.score });
      }
    }
  }
  return { lista, combos };
}

const { lista, combos } = partidas();

describe('refazerBanho: o conferidor enxuto do servidor da o mesmo que a reexecucao completa', () => {
  test('a amostra tem partidas longas e combos', () => {
    expect(lista.length).toBe(DIAS.length * ROBOS.length * 3);
    expect(Math.max(...lista.map((p) => p.moves.length))).toBeGreaterThan(150);
    expect(combos).toBeGreaterThan(0);
  });

  test('o bonus de tabuleiro vazio (raro nos robos; partida achada por busca e gravada)', () => {
    const seed = banhoSeed('2027-02-07');
    const moves = [{ tray: 1, col: 0, row: 0 }, { tray: 2, col: 3, row: 0 }];
    const g = new Game(seed, 'banho');
    expect(g.play(1, 0, 0)?.emptyBoardBonus).toBe(false);
    expect(g.play(2, 3, 0)?.emptyBoardBonus).toBe(true);
    expect(refazerBanho(seed, moves)).toEqual({ score: 1180, over: false });
    expect(completa(seed, moves)).toEqual({ score: 1180, over: false });
  });

  test('as partidas inteiras: mesmos pontos, e acabadas', () => {
    for (const p of lista) expect(refazerBanho(p.seed, p.moves)).toEqual({ score: p.score, over: true });
  });

  test('os pedacos de partida: mesmos pontos e mesmo fim (ainda em andamento)', () => {
    for (const p of lista) {
      for (const n of [0, 1, 2, 3, Math.floor(p.moves.length / 2), p.moves.length - 1]) {
        const moves = p.moves.slice(0, Math.max(0, n));
        expect(refazerBanho(p.seed, moves)).toEqual(completa(p.seed, moves));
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
        expect(refazerBanho(p.seed, moves)).toEqual(esperado);
        if (esperado === null) recusas++;
        else aceitas++;
      }
    }
    expect(recusas).toBeGreaterThan(50);
    expect(aceitas).toBeGreaterThan(50);
  });

  test('jogada depois do fim, peca ja usada, bandeja e casa fora do tabuleiro: recusa', () => {
    const p = lista.find((x) => x.moves.length > 10)!;
    expect(refazerBanho(p.seed, [...p.moves, p.moves[0]])).toBeNull();
    expect(refazerBanho(p.seed, [p.moves[0], p.moves[0]])).toBeNull();
    for (const m of [{ tray: 3, col: 0, row: 0 }, { tray: -1, col: 0, row: 0 }, { tray: 0, col: 8, row: 0 }, { tray: 0, col: 0, row: -1 }, { tray: 0.5, col: 0, row: 0 }, { tray: 0, col: 1.5, row: 0 }]) {
      expect(refazerBanho(p.seed, [m])).toBeNull();
    }
  });
});

describe('conferirBanho', () => {
  const p = lista[0];
  const day = DIAS[0];
  test('aceita a partida acabada com os pontos certos', () => {
    expect(conferirBanho({ day, seed: p.seed, score: p.score, moves: p.moves })).toBe(true);
  });
  test('recusa pontos errados, partida em andamento e semente de outro dia', () => {
    expect(conferirBanho({ day, seed: p.seed, score: p.score + 10, moves: p.moves })).toBe(false);
    expect(conferirBanho({ day, seed: p.seed, score: completa(p.seed, p.moves.slice(0, -1))!.score, moves: p.moves.slice(0, -1) })).toBe(false);
    expect(conferirBanho({ day: DIAS[1], seed: p.seed, score: p.score, moves: p.moves })).toBe(false);
  });
});
