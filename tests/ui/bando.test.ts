import { describe, expect, test } from 'vitest';
import { ACCESSORIES, BANDO_MAX, DEFAULT_BANDO, accessoryFor, parseBando, toggleBando } from '../../src/ui/bando';

describe('bando', () => {
  test('sao 7 acessorios para escolher: a laranjinha fica de fora, porque e a moeda', () => {
    expect(ACCESSORIES).toHaveLength(7);
    expect(ACCESSORIES as readonly string[]).not.toContain('laranjinha');
    expect(DEFAULT_BANDO).toHaveLength(BANDO_MAX);
  });

  test('tocar num acessorio do bando tira; tocar num de fora poe, ate 3', () => {
    expect(toggleBando(['chapeu', 'flor'], 'chapeu')).toEqual(['flor']);
    expect(toggleBando(['chapeu', 'flor'], 'gorro')).toEqual(['chapeu', 'flor', 'gorro']);
    expect(toggleBando([], 'coroa')).toEqual(['coroa']);
  });

  test('com o bando cheio, mais um nao entra e ninguem sai', () => {
    const full = ['chapeu', 'flor', 'gorro'] as const;
    expect(toggleBando(full, 'oculos')).toEqual(full);
  });

  test('sem nada guardado no aparelho vale o bando inicial; o bando vazio guardado continua vazio', () => {
    expect(parseBando(null)).toEqual(DEFAULT_BANDO);
    expect(parseBando('[]')).toEqual([]);
    expect(parseBando('["gorro","coroa"]')).toEqual(['gorro', 'coroa']);
  });

  test('texto guardado estragado nao quebra: nomes desconhecidos, repetidos e alem de 3 sao descartados', () => {
    expect(parseBando('isto nao e json')).toEqual(DEFAULT_BANDO);
    expect(parseBando('{"a":1}')).toEqual(DEFAULT_BANDO);
    expect(parseBando('["gorro","laranjinha","gorro",7,"flor","coroa","oculos"]')).toEqual(['gorro', 'flor', 'coroa']);
  });

  test('a vaga da capivara vira o acessorio do bando; sem vaga ou sem bando, nada', () => {
    const bando = ['chapeu', 'patinho', 'flor'] as const;
    expect([0, 1, 2].map((v) => accessoryFor(bando, v))).toEqual(['chapeu', 'patinho', 'flor']);
    expect(accessoryFor(bando, null)).toBeNull();
    expect(accessoryFor([], 1)).toBeNull();
  });

  test('com menos de 3 acessorios as vagas dao a volta, e toda capivara sorteada continua enfeitada', () => {
    expect([0, 1, 2].map((v) => accessoryFor(['gorro', 'coroa'], v))).toEqual(['gorro', 'coroa', 'gorro']);
    expect([0, 1, 2].map((v) => accessoryFor(['oculos'], v))).toEqual(['oculos', 'oculos', 'oculos']);
  });
});
