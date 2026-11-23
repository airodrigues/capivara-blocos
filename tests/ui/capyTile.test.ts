import { Texture } from 'pixi.js';
import { describe, expect, test } from 'vitest';
import type { Textures } from '../../src/ui/assets';
import { CapyTile } from '../../src/ui/capyTile';
import { CELL } from '../../src/ui/layout';

/** Qualquer figura pedida vale uma textura branca: aqui so interessa o movimento. */
const tex = new Proxy({}, { get: () => Texture.WHITE }) as Textures;

/** O boiar mexe 0,8 ponto para cima ou para baixo; em repouso ele anda em pixels inteiros, entao chega a 1. */
const BOB = 1;

describe('impulsos da capivara', () => {
  test('em repouso so boia: fica no lugar, sem escala nem giro', () => {
    const tile = new CapyTile(tex, false);
    for (const time of [0, 700, 1500, 9000]) {
      tile.animate(time);
      expect(tile.body.x).toBe(CELL / 2);
      expect(Math.abs(tile.body.y - CELL)).toBeLessThanOrEqual(BOB);
      expect(tile.body.scale.x).toBe(1);
      expect(tile.body.scale.y).toBe(1);
      expect(tile.body.rotation).toBe(0);
    }
  });

  test('o impulso espera a hora de comecar, anda de 0 a 1 e depois a capivara volta ao repouso', () => {
    const tile = new CapyTile(tex, false);
    const seen: number[] = [];
    tile.move(1000, 200, (p, o) => {
      seen.push(p);
      o.x += 10 * (1 - p);
    });
    tile.animate(900);
    expect(seen).toEqual([]);
    expect(tile.body.x).toBe(CELL / 2);
    tile.animate(1000);
    expect(tile.body.x).toBe(CELL / 2 + 10);
    tile.animate(1100);
    expect(tile.body.x).toBe(CELL / 2 + 5);
    tile.animate(1200);
    tile.animate(1300);
    expect(seen).toEqual([0, 0.5, 1]);
    expect(tile.body.x).toBe(CELL / 2);
  });

  test('com `hold`, o estado inicial ja vale antes da hora: a capivara que vai cair ja aparece no alto', () => {
    const tile = new CapyTile(tex, false);
    tile.move(500, 100, (p, o) => (o.y -= 30 * (1 - p)), true);
    tile.animate(100);
    expect(tile.body.y).toBeLessThan(CELL - 30 + BOB + 0.001);
    tile.animate(600);
    expect(Math.abs(tile.body.y - CELL)).toBeLessThanOrEqual(BOB);
  });

  test('dois impulsos na mesma capivara se somam, em vez de um apagar o outro', () => {
    const tile = new CapyTile(tex, false);
    tile.move(0, 100, (_p, o) => {
      o.x += 4;
      o.sx *= 1.2;
    });
    tile.move(0, 300, (_p, o) => {
      o.x += 3;
      o.sx *= 0.5;
      o.rot += 0.1;
    });
    tile.animate(50);
    expect(tile.body.x).toBeCloseTo(CELL / 2 + 7);
    expect(tile.body.scale.x).toBeCloseTo(0.6);
    expect(tile.body.rotation).toBeCloseTo(0.1);
    // o primeiro acabou; o segundo segue sozinho
    tile.animate(100);
    tile.animate(200);
    expect(tile.body.x).toBeCloseTo(CELL / 2 + 3);
    expect(tile.body.scale.x).toBeCloseTo(0.5);
  });

  test('largar os impulsos devolve a capivara ao repouso na hora, mesmo sem outro quadro', () => {
    const tile = new CapyTile(tex, false);
    tile.move(0, 1000, (_p, o) => {
      o.x += 9;
      o.sy *= 0.7;
      o.rot += 0.3;
    });
    tile.setExcited(0);
    tile.animate(100);
    expect(tile.body.x).not.toBe(CELL / 2);
    tile.clearMotions();
    expect(tile.body.x).toBe(CELL / 2);
    expect(tile.body.y).toBe(CELL);
    expect(tile.body.scale.y).toBe(1);
    expect(tile.body.rotation).toBe(0);
    tile.animate(200);
    expect(tile.body.scale.y).toBe(1);
    expect(Math.abs(tile.body.y - CELL)).toBeLessThanOrEqual(BOB);
  });

  test('animada pela fileira que vai fechar, a capivara da pulinhos para cima e para quando acalma', () => {
    const tile = new CapyTile(tex, false);
    tile.setExcited(0);
    let highest = CELL;
    for (let time = 0; time < 1200; time += 16) {
      tile.animate(time);
      highest = Math.min(highest, tile.body.y);
      expect(tile.body.y).toBeLessThanOrEqual(CELL + BOB);
    }
    expect(highest).toBeLessThan(CELL - 3);
    tile.setExcited(null);
    for (let time = 1200; time < 2400; time += 16) {
      tile.animate(time);
      expect(Math.abs(tile.body.y - CELL)).toBeLessThanOrEqual(BOB);
      expect(tile.body.scale.y).toBe(1);
    }
  });

  test('tirar da agua esconde a celula de agua e a linha d\'agua; devolver mostra de novo', () => {
    const piece = new CapyTile(tex, true);
    // camadas da capivara de peca: agua, corpo, linha d'agua, "z"
    const [water, , line] = piece.children;
    piece.setLift(1);
    expect(water.alpha).toBe(0);
    expect(line.alpha).toBe(0);
    piece.setLift(0);
    expect(water.alpha).toBe(1);
    expect(line.alpha).toBe(1);
    // a capivara do tabuleiro nao tem celula de agua propria: so a linha
    const onBoard = new CapyTile(tex, false);
    onBoard.setLift(1);
    expect(onBoard.children[1].alpha).toBe(0);
  });
});
