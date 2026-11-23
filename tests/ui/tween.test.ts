import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Tweens } from '../../src/ui/tween';

describe('animacoes por tempo', () => {
  beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  test('a animacao espera o atraso, anda de 0 a 1 e avisa quando termina', () => {
    const tweens = new Tweens();
    const seen: number[] = [];
    let done = 0;
    tweens.add(100, (p) => seen.push(p), { delay: 50, done: () => done++ });
    tweens.tick(50);
    expect(seen).toEqual([]);
    tweens.tick(50);
    tweens.tick(50);
    expect(seen).toEqual([0.5, 1]);
    expect(done).toBe(1);
    tweens.tick(50);
    expect(seen).toHaveLength(2);
  });

  test('animacao de um objeto que deixou de existir para na hora, sem mexer nele e sem avisar que terminou', () => {
    // a peca pega da bandeja cresce em 90 ms; encaixada antes disso, ela e destruida no meio da animacao
    const tweens = new Tweens();
    const piece = { destroyed: false, scale: 0.6 };
    let done = 0;
    tweens.add(90, (p) => {
      if (piece.destroyed) throw new Error('mexeu em peca destruida');
      piece.scale = 0.6 + 0.4 * p;
    }, { alive: () => !piece.destroyed, done: () => done++ });
    tweens.tick(30);
    expect(piece.scale).toBeCloseTo(0.733, 3);
    piece.destroyed = true;
    expect(() => tweens.tick(30)).not.toThrow();
    tweens.tick(30);
    tweens.tick(30);
    expect(piece.scale).toBeCloseTo(0.733, 3);
    expect(done).toBe(0);
  });

  test('o objeto que deixou de existir durante o atraso nem comeca a animar', () => {
    const tweens = new Tweens();
    let alive = true;
    let updates = 0;
    tweens.add(100, () => updates++, { delay: 200, alive: () => alive });
    tweens.tick(100);
    alive = false;
    tweens.tick(100);
    tweens.tick(100);
    expect(updates).toBe(0);
  });

  test('uma animacao que da erro e descartada e as outras continuam: o relogio do jogo nao pode parar', () => {
    const tweens = new Tweens();
    let broken = 0;
    const seen: number[] = [];
    let after = 0;
    tweens.add(100, () => {
      broken++;
      throw new Error('animacao quebrada');
    });
    tweens.add(100, (p) => seen.push(p));
    tweens.add(50, () => undefined, { done: () => { throw new Error('fim quebrado'); } });
    tweens.after(100, () => after++);
    expect(() => tweens.tick(50)).not.toThrow();
    expect(() => tweens.tick(50)).not.toThrow();
    tweens.tick(50);
    expect(broken).toBe(1);
    expect(seen).toEqual([0.5, 1]);
    expect(after).toBe(1);
    expect(console.warn).toHaveBeenCalledTimes(2);
  });

  test('animacao criada dentro de outra comeca no quadro seguinte', () => {
    const tweens = new Tweens();
    const seen: number[] = [];
    tweens.after(10, () => tweens.add(100, (p) => seen.push(p)));
    tweens.tick(10);
    tweens.tick(0);
    expect(seen).toEqual([]);
    tweens.tick(50);
    expect(seen).toEqual([0.5]);
  });
});
