import { describe, expect, test } from 'vitest';
import { EMPTY_BOARD_BONUS, comboMultiplier, moveScore, nextCombo } from '../../src/core/scoring';

describe('pontuacao', () => {
  test('encaixe sem limpeza vale 10 por capivara', () => {
    expect(moveScore(4, 0, 0)).toBe(40);
  });

  test('1, 2 e 3 fileiras valem 100, 400 e 900 antes do combo', () => {
    expect(moveScore(0, 1, 1)).toBe(100);
    expect(moveScore(0, 2, 1)).toBe(400);
    expect(moveScore(0, 3, 1)).toBe(900);
  });

  test('soma encaixe e limpeza na mesma jogada', () => {
    expect(moveScore(5, 1, 1)).toBe(150);
  });

  test('multiplicador sobe 0,5 por combo a partir do segundo', () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(1)).toBe(1);
    expect(comboMultiplier(2)).toBe(1.5);
    expect(comboMultiplier(3)).toBe(2);
  });

  test('multiplicador para em 5', () => {
    expect(comboMultiplier(9)).toBe(5);
    expect(comboMultiplier(30)).toBe(5);
  });

  test('limpeza com combo 3 dobra o valor da fileira', () => {
    expect(moveScore(2, 1, 3)).toBe(20 + 200);
  });

  test('banho vazio vale 1000', () => {
    expect(EMPTY_BOARD_BONUS).toBe(1000);
  });
});

describe('combo', () => {
  test('sobe 1 em jogada que limpa e zera a contagem de jogadas secas', () => {
    expect(nextCombo({ combo: 2, dry: 2 }, 1)).toEqual({ combo: 3, dry: 0 });
  });

  test('continua vivo com 1 e 2 jogadas secas', () => {
    expect(nextCombo({ combo: 2, dry: 0 }, 0)).toEqual({ combo: 2, dry: 1 });
    expect(nextCombo({ combo: 2, dry: 1 }, 0)).toEqual({ combo: 2, dry: 2 });
  });

  test('zera na terceira jogada seca seguida', () => {
    expect(nextCombo({ combo: 2, dry: 2 }, 0)).toEqual({ combo: 0, dry: 3 });
  });

  test('limpar depois de zerar recomeca em 1', () => {
    expect(nextCombo({ combo: 0, dry: 3 }, 2)).toEqual({ combo: 1, dry: 0 });
  });
});
