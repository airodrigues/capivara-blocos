import { describe, expect, test } from 'vitest';
import { Particles } from '../../src/ui/particles';

const drop = { x: 10, y: 20, vx: 30, vy: -100, gravity: 500, life: 400 };

describe('particulas com reserva', () => {
  test('a particula anda pelo relogio do jogo e some no fim da vida', () => {
    const fx = new Particles(10);
    expect(fx.spawn('drop', drop)).toBe(true);
    expect(fx.count).toBe(1);
    const g = fx.children[0];
    expect(g.visible).toBe(true);
    fx.tick(200);
    expect(g.x).toBeCloseTo(16);
    expect(g.y).toBeCloseTo(20 - 20 + 10);
    fx.tick(199);
    expect(fx.count).toBe(1);
    fx.tick(1);
    expect(fx.count).toBe(0);
    expect(g.visible).toBe(false);
  });

  test('com atraso, a particula so aparece depois dele', () => {
    const fx = new Particles(10);
    fx.spawn('spark', { ...drop, delay: 100 });
    const g = fx.children[0];
    expect(g.visible).toBe(false);
    fx.tick(99);
    expect(g.visible).toBe(false);
    fx.tick(1);
    expect(g.visible).toBe(true);
    fx.tick(400);
    expect(fx.count).toBe(0);
  });

  test('ha um teto de particulas vivas: a que passa dele e descartada', () => {
    const fx = new Particles(5);
    for (let i = 0; i < 5; i++) expect(fx.spawn('drop', drop)).toBe(true);
    expect(fx.spawn('drop', drop)).toBe(false);
    expect(fx.spawn('ring', drop)).toBe(false);
    expect(fx.count).toBe(5);
    expect(fx.children).toHaveLength(5);
  });

  test('os desenhos sao reaproveitados: depois de muitos respingos nao sobra desenho novo', () => {
    const fx = new Particles(8);
    for (let round = 0; round < 50; round++) {
      for (let i = 0; i < 8; i++) fx.spawn('drop', drop);
      fx.tick(400);
    }
    expect(fx.count).toBe(0);
    expect(fx.children).toHaveLength(8);
  });

  test('um salto grande do relogio encerra tudo de uma vez, sem particula perdida', () => {
    const fx = new Particles(20);
    for (let i = 0; i < 20; i++) fx.spawn(i % 2 ? 'drop' : 'puff', { ...drop, delay: i * 10 });
    fx.tick(21000);
    expect(fx.count).toBe(0);
    expect(fx.children.every((g) => !g.visible)).toBe(true);
  });

  test('partida nova apaga as particulas na hora e guarda os desenhos para depois', () => {
    const fx = new Particles(20);
    for (let i = 0; i < 6; i++) fx.spawn('ring', drop);
    fx.reset();
    expect(fx.count).toBe(0);
    expect(fx.children.every((g) => !g.visible)).toBe(true);
    for (let i = 0; i < 6; i++) fx.spawn('ring', drop);
    expect(fx.children).toHaveLength(6);
  });

  test('os tipos da festa (rastro, faisca, confete) voltam a reserva como os outros', () => {
    const fx = new Particles(9);
    for (let round = 0; round < 20; round++) {
      for (const kind of ['rastro', 'faisca', 'confete'] as const) for (let i = 0; i < 3; i++) fx.spawn(kind, drop);
      fx.tick(400);
    }
    expect(fx.count).toBe(0);
    expect(fx.children).toHaveLength(9);
  });

  test('a faisca soma o brilho (blend aditivo); o confete e o rastro nao', () => {
    const fx = new Particles(10);
    fx.spawn('faisca', drop);
    fx.spawn('confete', drop);
    fx.spawn('rastro', drop);
    expect(fx.children[0].blendMode).toBe('add');
    expect(fx.children[1].blendMode).not.toBe('add');
  });

  test('a particula pode ter cor (os fogos tem 4)', () => {
    const fx = new Particles(10);
    fx.spawn('faisca', { ...drop, tint: 0xff6eaa });
    expect(fx.children[0].tint).toBe(0xff6eaa);
    fx.tick(400);
    fx.spawn('faisca', drop);
    expect(fx.children[0].tint).toBe(0xffffff);
  });
});
