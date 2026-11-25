import { describe, expect, test } from 'vitest';
import { replay } from '../../src/core/game';
import { medir, tetoDeJogadas } from '../../src/robo/cpu';
import { guloso } from '../../src/robo/robos';
import { jogarPartida } from '../../src/robo/rodada';

describe('teto de jogadas pela medicao da CPU', () => {
  test('o frio nao entra no custo por jogada, e o custo fixo sai do limite', () => {
    expect(tetoDeJogadas([{ jogadas: 200, frioMs: 9, piorMs: 1 }], 3, 0.5)).toBe(500);
  });

  test('as partidas curtas (menos de 150 jogadas) nao entram no custo por jogada', () => {
    expect(tetoDeJogadas([{ jogadas: 50, frioMs: 1, piorMs: 0.5 }, { jogadas: 200, frioMs: 1, piorMs: 1 }], 3, 0)).toBe(600);
  });

  test('o teto fica em ate 5 vezes a maior partida medida, arredondado para baixo em centenas', () => {
    expect(tetoDeJogadas([{ jogadas: 150, frioMs: 0.1, piorMs: 0.15 }], 3, 0)).toBe(700);
  });

  test('so partidas curtas da 0', () => {
    expect(tetoDeJogadas([{ jogadas: 100, frioMs: 1, piorMs: 0.1 }], 3, 0)).toBe(0);
    expect(tetoDeJogadas([], 3, 0)).toBe(0);
  });

  test('medir chama o conferidor 1 + repeticoes vezes por partida e devolve as jogadas de cada uma', () => {
    const partidas = [1, 2].map((s) => {
      const p = jogarPartida(s * 7919, guloso);
      return { seed: s * 7919, moves: p.game.moves };
    });
    let chamadas = 0;
    const medidas = medir(partidas, (seed, moves) => {
      chamadas++;
      return replay(seed, moves);
    }, 3);
    expect(chamadas).toBe(8);
    expect(medidas.map((m) => m.jogadas)).toEqual(partidas.map((p) => p.moves.length));
    for (const m of medidas) {
      expect(m.frioMs).toBeGreaterThanOrEqual(0);
      expect(m.piorMs).toBeGreaterThanOrEqual(0);
    }
  });
});
