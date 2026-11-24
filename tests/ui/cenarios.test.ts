import { describe, expect, test } from 'vitest';
import {
  FREE_SCENES, FX_KEEP_OUT, SCENES, SCENE_FX_EVERY, SCENE_PRICES, SCENE_TITLES, buyScene, chooseScene, missingForScene, parseActiveScene, parseOwnedScenes,
  sceneParticle, type Rect,
} from '../../src/ui/cenarios';
import { flightAt } from '../../src/ui/fxMath';
import { ease } from '../../src/ui/tween';

describe('cenarios', () => {
  test('os 3 cenarios tem nome e preco: a pedra de graca, lagoa e ofuro a 1.200', () => {
    expect(SCENES).toEqual(['pedra', 'lagoa', 'ofuro']);
    expect(SCENE_PRICES).toEqual({ pedra: 0, lagoa: 1200, ofuro: 1200 });
    expect(FREE_SCENES).toEqual(['pedra']);
    for (const id of SCENES) expect(SCENE_TITLES[id]).not.toBe('');
  });

  test('o que o jogador tem: a pedra sempre; texto estragado ou estranho vale so a pedra', () => {
    expect(parseOwnedScenes(null)).toEqual(['pedra']);
    expect(parseOwnedScenes('{')).toEqual(['pedra']);
    expect(parseOwnedScenes('"lagoa"')).toEqual(['pedra']);
    expect(parseOwnedScenes('["ofuro","lagoa","ofuro","praia"]')).toEqual(['pedra', 'lagoa', 'ofuro']);
  });

  test('o cenario em uso so vale se o jogador tem; senao a pedra', () => {
    expect(parseActiveScene(null, ['pedra'])).toBe('pedra');
    expect(parseActiveScene('lagoa', ['pedra', 'lagoa'])).toBe('lagoa');
    expect(parseActiveScene('lagoa', ['pedra'])).toBe('pedra');
    expect(parseActiveScene('praia', ['pedra', 'lagoa'])).toBe('pedra');
  });

  test('compra: sem saldo nada muda, com saldo exato sai e a carteira fica em zero, repetida nada muda', () => {
    expect(buyScene(1199, ['pedra'], 'lagoa')).toEqual({ bought: false, wallet: 1199, owned: ['pedra'] });
    expect(buyScene(1200, ['pedra'], 'lagoa')).toEqual({ bought: true, wallet: 0, owned: ['pedra', 'lagoa'] });
    expect(buyScene(5000, ['pedra', 'lagoa'], 'lagoa')).toEqual({ bought: false, wallet: 5000, owned: ['pedra', 'lagoa'] });
    expect(buyScene(5000, ['pedra'], 'pedra').bought).toBe(false);
    expect(buyScene(5000, ['pedra', 'ofuro'], 'lagoa').owned).toEqual(['pedra', 'lagoa', 'ofuro']);
    expect(missingForScene(200, 'ofuro')).toBe(1000);
    expect(missingForScene(1500, 'ofuro')).toBe(0);
  });

  /** Gerador com semente fixa (LCG), para o teste do efeito ser sempre o mesmo. */
  const seeded = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const hits = (r: Rect, x: number, y: number, rx: number, ry: number) =>
    x + rx > r.x && x - rx < r.x + r.w && y + ry > r.y && y - ry < r.y + r.h;

  test('o efeito de cada cenario nunca passa sobre o tabuleiro nem sobre a pontuacao', () => {
    for (const id of SCENES) {
      const rand = seeded(7);
      for (let i = 0; i < 2000; i++) {
        const { kind, options } = sceneParticle(id, rand);
        const [s0, s1] = options.scale ?? [1, 1];
        for (let ms = 0; ms <= options.life; ms += 100) {
          const { x, y } = flightAt(options, ms);
          const s = s0 + (s1 - s0) * ease.out(Math.min(1, ms / options.life));
          const [rx, ry] = kind === 'ring' ? [21.4 * s, 15.2 * s] : [7 * s, 7 * s];
          for (const r of FX_KEEP_OUT) {
            if (hits(r, x, y, rx, ry)) throw new Error(`${id}: particula ${i} em (${x.toFixed(1)}, ${y.toFixed(1)}) aos ${ms} ms toca ${JSON.stringify(r)}`);
          }
          expect(x - rx >= 0 && x + rx <= 390 && y - ry >= 0 && y + ry <= 844).toBe(true);
        }
      }
    }
  });

  test('o efeito usa o desenho certo e sai a cada 1 a 2 segundos', () => {
    const r = seeded(1);
    expect(sceneParticle('pedra', r).kind).toBe('puff');
    expect(sceneParticle('ofuro', r).kind).toBe('puff');
    expect(sceneParticle('lagoa', r).kind).toBe('ring');
    expect(SCENE_FX_EVERY).toEqual([1000, 2000]);
  });

  test('escolha: so o que o jogador tem', () => {
    expect(chooseScene(['pedra'], 'pedra', 'ofuro')).toBe('pedra');
    expect(chooseScene(['pedra', 'ofuro'], 'pedra', 'ofuro')).toBe('ofuro');
  });
});
