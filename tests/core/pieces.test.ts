import { describe, expect, test } from 'vitest';
import { SHAPES, shapeById } from '../../src/core/pieces';

describe('conjunto de pecas', () => {
  test('tem as 27 formas da especificacao', () => {
    expect(SHAPES).toHaveLength(27);
  });

  test('cada forma tem id unico', () => {
    expect(new Set(SHAPES.map((s) => s.id)).size).toBe(SHAPES.length);
  });

  test('cada forma comeca na coluna 0 e na linha 0', () => {
    for (const s of SHAPES) {
      expect(Math.min(...s.cells.map(([dx]) => dx)), s.id).toBe(0);
      expect(Math.min(...s.cells.map(([, dy]) => dy)), s.id).toBe(0);
    }
  });

  test('size e o numero de celulas, sem celula repetida', () => {
    for (const s of SHAPES) {
      expect(s.size, s.id).toBe(s.cells.length);
      expect(new Set(s.cells.map(([dx, dy]) => `${dx},${dy}`)).size, s.id).toBe(s.cells.length);
    }
  });

  test('contagem por tamanho: 1, 2, 3, 4, 5 e 9 celulas', () => {
    const count = (n: number) => SHAPES.filter((s) => s.size === n).length;
    expect(count(1)).toBe(1); // 1x1
    expect(count(2)).toBe(2); // linha de 2, deitada e em pe
    expect(count(3)).toBe(6); // linha de 3 (2) + L pequeno (4)
    expect(count(4)).toBe(11); // linha de 4 (2) + 2x2 + T (4) + S (2) + Z (2)
    expect(count(5)).toBe(6); // linha de 5 (2) + L grande (4)
    expect(count(9)).toBe(1); // 3x3
  });

  test('a linha de 5 deitada ocupa 5 colunas e 1 linha', () => {
    const s = shapeById('linha5-h');
    expect(s.cells).toEqual([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]]);
  });

  test('shapeById recusa id desconhecido', () => {
    expect(() => shapeById('nao-existe')).toThrow();
  });
});
