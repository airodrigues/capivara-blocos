import { describe, expect, test } from 'vitest';
import { D1Ranking } from '../../servidor/src/rankingD1';
import { bancoDeTeste } from './sqlite';
import type { D1Database } from '../../servidor/src/rankingD1';

const loja = () => new D1Ranking(bancoDeTeste());
const T1 = '2026-11-24T12:00:00.000Z';
const T2 = '2026-11-24T13:00:00.000Z';
const T3 = '2026-11-24T14:00:00.000Z';

describe('aceitar: uma partida conta uma vez', () => {
  test('a 1a vez e nova; o mesmo jogador de novo e "mesma", com a semana e a hora da 1a vez; outro jogador e "outra"', async () => {
    const r = loja();
    expect(await r.aceitar('k1', 'a', 100, 'S2026-48', 'A2026', T1)).toEqual({ estado: 'nova', semana: 'S2026-48', ano: 'A2026', criado: T1 });
    expect(await r.aceitar('k1', 'a', 100, 'S2026-49', 'A2026', T2)).toEqual({ estado: 'mesma', semana: 'S2026-48', ano: 'A2026', criado: T1 });
    expect(await r.aceitar('k1', 'b', 100, 'S2026-49', 'A2026', T2)).toEqual({ estado: 'outra', semana: 'S2026-48', ano: 'A2026', criado: T1 });
  });
});

describe('apelidos', () => {
  test('o 2o jogador com o mesmo apelido recebe null; o 1o, pedindo outro, recebe o que ja tinha', async () => {
    const r = loja();
    expect(await r.apelidoDe('a')).toBeNull();
    expect(await r.reservarApelido('a', 'Manga Lunar', T1)).toBe('Manga Lunar');
    expect(await r.reservarApelido('b', 'Manga Lunar', T1)).toBeNull();
    expect(await r.reservarApelido('a', 'Ipê Veloz', T2)).toBe('Manga Lunar');
    expect(await r.apelidoDe('a')).toBe('Manga Lunar');
    expect(await r.apelidoDe('b')).toBeNull();
  });
});

describe('guardarMelhor', () => {
  test('a 1a vez e verdadeiro; menos ou o mesmo tanto e falso e nao muda a hora; mais e verdadeiro', async () => {
    const r = loja();
    await r.reservarApelido('a', 'Manga Lunar', T1);
    expect(await r.guardarMelhor('S2026-48', 'a', 500, T1, 1, '[]')).toBe(true);
    expect(await r.guardarMelhor('S2026-48', 'a', 400, T2, 1, '[]')).toBe(false);
    expect(await r.guardarMelhor('S2026-48', 'a', 500, T2, 1, '[]')).toBe(false);
    expect(await r.top('S2026-48', 10)).toEqual([{ jogador: 'a', apelido: 'Manga Lunar', pontos: 500 }]);
    // a hora nao mudou: quem empatar em 500 depois de T1 fica atras
    await r.reservarApelido('b', 'Ipê Veloz', T1);
    await r.guardarMelhor('S2026-48', 'b', 500, T2, 1, '[]');
    expect((await r.posicao('S2026-48', 'a'))?.posicao).toBe(1);
    expect(await r.guardarMelhor('S2026-48', 'a', 600, T3, 1, '[]')).toBe(true);
    expect(await r.posicao('S2026-48', 'a')).toEqual({ posicao: 1, pontos: 600 });
  });
});

describe('o melhor guarda a partida inteira (semente e jogadas), para conferir um placar suspeito', () => {
  test('a semente e as jogadas ficam na linha do melhor', async () => {
    const db: D1Database = bancoDeTeste();
    const r = new D1Ranking(db);
    await r.guardarMelhor('S2026-48', 'a', 500, T1, 4242, '[{"tray":0,"col":1,"row":2}]');
    const linha = await db.prepare('SELECT semente, jogadas FROM ranking_melhores WHERE periodo = ? AND jogador = ?').bind('S2026-48', 'a').first<{ semente: number; jogadas: string }>();
    expect(linha).toEqual({ semente: 4242, jogadas: '[{"tray":0,"col":1,"row":2}]' });
  });
});

describe('posicao e top', () => {
  async function tres() {
    const r = loja();
    for (const [j, a] of [['a', 'Manga Lunar'], ['b', 'Ipê Veloz'], ['c', 'Caju Gentil']]) await r.reservarApelido(j, a, T1);
    await r.guardarMelhor('S2026-48', 'a', 300, T2, 1, '[]');
    await r.guardarMelhor('S2026-48', 'b', 300, T1, 1, '[]');
    await r.guardarMelhor('S2026-48', 'c', 900, T3, 1, '[]');
    await r.guardarMelhor('S2026-49', 'a', 50, T3, 1, '[]');
    return r;
  }

  test('o empate e desfeito pela hora mais antiga; fora do periodo da null', async () => {
    const r = await tres();
    expect(await r.posicao('S2026-48', 'c')).toEqual({ posicao: 1, pontos: 900 });
    expect(await r.posicao('S2026-48', 'b')).toEqual({ posicao: 2, pontos: 300 });
    expect(await r.posicao('S2026-48', 'a')).toEqual({ posicao: 3, pontos: 300 });
    expect(await r.posicao('S2026-49', 'b')).toBeNull();
  });

  test('top: em ordem, com no maximo n, so do periodo pedido', async () => {
    const r = await tres();
    expect(await r.top('S2026-48', 10)).toEqual([
      { jogador: 'c', apelido: 'Caju Gentil', pontos: 900 },
      { jogador: 'b', apelido: 'Ipê Veloz', pontos: 300 },
      { jogador: 'a', apelido: 'Manga Lunar', pontos: 300 },
    ]);
    expect(await r.top('S2026-48', 2)).toHaveLength(2);
    expect(await r.top('S2026-49', 10)).toEqual([{ jogador: 'a', apelido: 'Manga Lunar', pontos: 50 }]);
  });

  test('top de 10 com 12 jogadores', async () => {
    const r = loja();
    for (let i = 0; i < 12; i++) {
      await r.reservarApelido(`j${i}`, `Apelido ${i}`, T1);
      await r.guardarMelhor('A2026', `j${i}`, 100 * i, T1, 1, '[]');
    }
    const top = await r.top('A2026', 10);
    expect(top).toHaveLength(10);
    expect(top[0].pontos).toBe(1100);
    expect((await r.posicao('A2026', 'j0'))?.posicao).toBe(12);
  });
});
