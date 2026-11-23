import { describe, expect, test } from 'vitest';
import {
  BURST_BUDGET, CASCADE_MS_PER_CELL, burstPlan, cascadeDelay, flightAt, lineWord, shakeAmp, shakeOffset, squashSpring, wobble,
} from '../../src/ui/fxMath';

describe('contas dos efeitos', () => {
  test('a gota sobe, para no alto e cai: mesma posicao com um salto de relogio ou com varios pequenos', () => {
    const drop = { x: 100, y: 300, vx: 60, vy: -150, gravity: 600 };
    expect(flightAt(drop, 0)).toEqual({ x: 100, y: 300 });
    // o alto do arco fica em vy / gravity = 0,25 s
    const top = flightAt(drop, 250);
    expect(top.x).toBeCloseTo(115);
    expect(top.y).toBeCloseTo(300 - 18.75);
    expect(flightAt(drop, 249).y).toBeGreaterThan(top.y);
    expect(flightAt(drop, 251).y).toBeGreaterThan(top.y);
    // volta a altura de onde saiu no dobro do tempo
    expect(flightAt(drop, 500).y).toBeCloseTo(300);
  });

  test('amassar e quicar: comeca e termina em repouso, amassa primeiro e estica depois, sem exagero', () => {
    expect(squashSpring(0)).toBe(0);
    expect(squashSpring(1)).toBe(0);
    expect(squashSpring(-0.2)).toBe(0);
    expect(squashSpring(3)).toBe(0);
    const samples = Array.from({ length: 101 }, (_, i) => squashSpring(i / 100));
    const peak = Math.max(...samples);
    const dip = Math.min(...samples);
    expect(peak).toBeGreaterThan(0.6);
    expect(peak).toBeLessThanOrEqual(1);
    expect(dip).toBeLessThan(-0.05);
    expect(samples.indexOf(peak)).toBeLessThan(samples.indexOf(dip));
    // o fim e manso: a capivara nao da um tranco ao parar
    expect(Math.abs(squashSpring(0.97))).toBeLessThan(0.01);
  });

  test('balanco de vizinha: vai, volta e para', () => {
    expect(wobble(0)).toBe(0);
    expect(wobble(1)).toBe(0);
    const samples = Array.from({ length: 101 }, (_, i) => wobble(i / 100));
    expect(Math.max(...samples)).toBeGreaterThan(0.5);
    expect(Math.max(...samples)).toBeLessThanOrEqual(1);
    expect(Math.min(...samples)).toBeLessThan(0);
  });

  test('a cascata da limpeza abre em onda a partir da peca e cabe no arpejo de 300 ms', () => {
    expect(cascadeDelay(0, 0)).toBe(0);
    expect(cascadeDelay(3, 0)).toBe(3 * CASCADE_MS_PER_CELL);
    expect(cascadeDelay(-3, 0)).toBe(cascadeDelay(3, 0));
    expect(cascadeDelay(0, 2)).toBe(cascadeDelay(2, 0));
    expect(cascadeDelay(3, 4)).toBe(5 * CASCADE_MS_PER_CELL);
    // a fileira inteira, com a peca numa ponta
    expect(cascadeDelay(7, 0)).toBeLessThanOrEqual(300);
  });

  test('o estouro cresce com o numero de fileiras', () => {
    const one = burstPlan(8, 1);
    const two = burstPlan(16, 2);
    expect(two.drops).toBeGreaterThan(one.drops);
    expect(two.sparks).toBeGreaterThan(one.sparks);
    expect(burstPlan(0, 0)).toEqual({ drops: 0, sparks: 0 });
  });

  test('o estouro nunca passa do teto de particulas, nem com o tabuleiro inteiro limpo', () => {
    for (let lines = 1; lines <= 16; lines++) {
      // n fileiras limpam no minimo 8 e no maximo 64 capivaras
      for (const cells of [8, 15, 22, 28, 39, 48, 64]) {
        const plan = burstPlan(cells, lines);
        // cada capivara solta gotas, brilhos, 1 onda e 1 vapor
        expect(cells * (plan.drops + plan.sparks + 2)).toBeLessThanOrEqual(BURST_BUDGET);
        expect(plan.drops).toBeGreaterThanOrEqual(1);
        expect(plan.sparks).toBeGreaterThanOrEqual(1);
      }
    }
  });

  test('tremor e palavra grande so com duas fileiras ou mais', () => {
    expect(shakeAmp(0)).toBe(0);
    expect(shakeAmp(1)).toBe(0);
    expect(lineWord(1)).toBeNull();
    expect(shakeAmp(2)).toBeGreaterThan(0);
    expect(shakeAmp(3)).toBeGreaterThan(shakeAmp(2));
    // por maior que seja a limpeza, o tabuleiro nao sai do lugar mais do que a folga da moldura
    expect(shakeAmp(12)).toBeLessThanOrEqual(6);
    expect(lineWord(2)).toBe('Duplo!');
    expect(lineWord(3)).toBe('Triplo!');
    expect(lineWord(6)).toBe('Demais!');
  });

  test('o tremor fica dentro do tamanho pedido, diminui e para no lugar', () => {
    expect(shakeOffset(0, 400, 4)).toEqual({ x: 0, y: 0 });
    expect(shakeOffset(400, 400, 4)).toEqual({ x: 0, y: 0 });
    expect(shakeOffset(9000, 400, 4)).toEqual({ x: 0, y: 0 });
    expect(shakeOffset(100, 400, 0)).toEqual({ x: 0, y: 0 });
    let early = 0;
    let late = 0;
    for (let ms = 1; ms < 400; ms++) {
      const { x, y } = shakeOffset(ms, 400, 4);
      const size = Math.hypot(x, y);
      expect(size).toBeLessThanOrEqual(4 * Math.SQRT2);
      if (ms < 100) early = Math.max(early, size);
      if (ms >= 300) late = Math.max(late, size);
    }
    expect(early).toBeGreaterThan(1.5);
    expect(late).toBeLessThan(early / 4);
  });
});
