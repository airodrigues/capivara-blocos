import { describe, expect, test } from 'vitest';
import { nomeDoPeriodo, segundosAteZerar } from '../../servidor/src/periodos';

const at = (iso: string) => new Date(iso);

describe('o nome do periodo (semana ISO e ano, no dia de Brasilia)', () => {
  test.each([
    ['2026-11-24T12:00:00Z', 'S2026-48'],
    ['2026-11-30T02:59:59Z', 'S2026-48'],
    ['2026-11-30T03:00:00Z', 'S2026-49'],
    ['2026-12-31T12:00:00Z', 'S2026-53'],
    ['2027-01-01T03:00:00Z', 'S2026-53'],
    ['2027-01-04T03:00:00Z', 'S2027-01'],
  ])('semana de %s e %s', (iso, nome) => {
    expect(nomeDoPeriodo('semana', at(iso))).toBe(nome);
  });

  test.each([
    ['2026-11-24T12:00:00Z', 'A2026'],
    ['2026-12-31T12:00:00Z', 'A2026'],
    ['2027-01-01T02:59:59Z', 'A2026'],
    ['2027-01-01T03:00:00Z', 'A2027'],
  ])('ano de %s e %s', (iso, nome) => {
    expect(nomeDoPeriodo('ano', at(iso))).toBe(nome);
  });
});

describe('quanto falta para o periodo zerar', () => {
  test('a semana zera na segunda as 0h de Brasilia (03:00 UTC)', () => {
    expect(segundosAteZerar('semana', at('2026-11-24T03:00:00Z'))).toBe(518400);
    expect(segundosAteZerar('semana', at('2026-11-30T02:59:59Z'))).toBe(1);
  });

  test('o ano zera em 1o de janeiro as 0h de Brasilia', () => {
    expect(segundosAteZerar('ano', at('2026-12-31T03:00:00Z'))).toBe(86400);
  });

  test('na hora exata da virada, o que zera e o periodo seguinte', () => {
    expect(segundosAteZerar('semana', at('2026-11-30T03:00:00Z'))).toBe(604800);
    expect(segundosAteZerar('ano', at('2027-01-01T03:00:00Z'))).toBe(365 * 86400);
  });
});
