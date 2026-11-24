import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/core/game';
import { guloso } from '../../src/robo/robos';
import type { OpcoesDaPartida, Partida } from '../../src/robo/rodada';
import { diaSeguinte, resumirSemanas, simularSemana, type Semana } from '../../src/robo/semana';

const vazia = (amigos: number[] = []): Partida => ({ jogadas: 0, pontos: 0, laranjas: 0, amigos, bateuTeto: false, game: null as unknown as Game });
const opcoes = { dias: 7, porDia: 4, inicio: '2026-12-01' };

describe('semana de um testador', () => {
  test('o dia seguinte vira mes e ano', () => {
    expect(diaSeguinte('2026-12-31')).toBe('2027-01-01');
    expect(diaSeguinte('2026-02-28')).toBe('2026-03-01');
  });

  test('sem nada no tabuleiro, cada dia rende so as 20 do Banho', () => {
    const s = simularSemana(1, guloso, { ...opcoes, jogar: () => vazia() });
    expect(s.porDia).toEqual([20, 20, 20, 20, 20, 20, 20]);
    expect(s.diaDoMarco).toEqual([null, null, null]);
    expect(s.fontes).toEqual({ tabuleiro: 0, banho: 140, missoes: 0, amigos: 0 });
  });

  test('amigo novo vai para o album, o repetido rende o valor do jogo', () => {
    const jogar = (_seed: number, _robo: unknown, o: OpcoesDaPartida = {}) => vazia(o.mode === 'banho' ? [] : [3]);
    const s = simularSemana(1, guloso, { ...opcoes, jogar });
    expect(s.porDia).toEqual([35, 40, 40, 40, 40, 40, 40]);
    expect(s.diaDoMarco).toEqual([4, null, null]);
    expect(s.fontes).toEqual({ tabuleiro: 0, banho: 140, missoes: 0, amigos: 27 * 5 });
  });

  test('sementes nunca se repetem na semana, mesmo com muitas partidas por dia', () => {
    const seeds: number[] = [];
    simularSemana(3, guloso, { ...opcoes, porDia: 12, jogar: (seed, _r, o = {}) => (o.mode === 'banho' ? undefined : seeds.push(seed), vazia()) });
    expect(seeds).toHaveLength(7 * 12);
    expect(new Set(seeds).size).toBe(seeds.length);
  });

  test('cada testador joga o Banho do dia do seu jeito, nas mesmas pecas', () => {
    const banhos: OpcoesDaPartida[] = [];
    const seedsDoBanho: number[] = [];
    const jogar = (seed: number, _r: unknown, o: OpcoesDaPartida = {}) => {
      if (o.mode === 'banho') {
        banhos.push(o);
        seedsDoBanho.push(seed);
      }
      return vazia();
    };
    simularSemana(1, guloso, { ...opcoes, dias: 1, jogar });
    simularSemana(2, guloso, { ...opcoes, dias: 1, jogar });
    expect(seedsDoBanho[0]).toBe(seedsDoBanho[1]);
    expect(banhos[0].sementeDoRobo).not.toBe(banhos[1].sementeDoRobo);
  });

  test('as missoes so contam depois da primeira partida, como no jogo', () => {
    const comMissoes: boolean[] = [];
    simularSemana(1, guloso, { ...opcoes, dias: 2, porDia: 2, jogar: (_s, _r, o = {}) => (comMissoes.push(o.aoJogar !== undefined), vazia()) });
    // dia 1: classico, classico, Banho; dia 2: classico, classico, Banho
    expect(comMissoes).toEqual([false, true, true, true, true, true]);
  });

  test('com o robo de verdade as laranjinhas do tabuleiro e das missoes entram', () => {
    const s = simularSemana(2, guloso, { ...opcoes, dias: 2 });
    expect(s.porDia).toHaveLength(2);
    for (const d of s.porDia) expect(d).toBeGreaterThan(20);
    expect(s.fontes.tabuleiro).toBeGreaterThan(0);
    expect(s.fontes.missoes).toBeGreaterThan(0);
    expect(s.fontes.banho).toBe(40);
    expect(s.fontes.tabuleiro + s.fontes.banho + s.fontes.missoes + s.fontes.amigos).toBe(s.porDia[0] + s.porDia[1]);
  });

  test('o resumo das semanas: media por dia, mediana do dia e quantos chegam', () => {
    const semanas: Semana[] = [
      { porDia: [10, 20], diaDoMarco: [2, 5, null], fontes: { tabuleiro: 30, banho: 0, missoes: 0, amigos: 0 } },
      { porDia: [30, 40], diaDoMarco: [3, null, null], fontes: { tabuleiro: 30, banho: 40, missoes: 0, amigos: 0 } },
      { porDia: [50, 60], diaDoMarco: [4, 6, null], fontes: { tabuleiro: 30, banho: 40, missoes: 20, amigos: 0 } },
    ];
    const r = resumirSemanas(semanas);
    expect(r.porDia).toBe(35);
    expect(r.fontesPorDia.tabuleiro).toBeCloseTo(15);
    expect(r.fontesPorDia.banho).toBeCloseTo(80 / 6);
    expect(r.fontesPorDia.missoes).toBeCloseTo(20 / 6);
    expect(r.fontesPorDia.amigos).toBe(0);
    expect(r.marcos).toEqual([
      { valor: 150, mediana: 3, chegam: 1 },
      { valor: 400, mediana: 6, chegam: 2 / 3 },
      { valor: 1100, mediana: null, chegam: 0 },
    ]);
  });
});
