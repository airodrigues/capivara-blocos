import { describe, expect, test } from 'vitest';
import { SIZE, canPlace, clearLines, createBoard, fitsAnywhere, fullLines, place, type Board } from '../../src/core/board';
import { SHAPES, shapeById, type Shape } from '../../src/core/pieces';
import { createRng } from '../../src/core/rng';
import { VISUAL_CHANCE, VISUAL_SLOTS, lineCompleters, nextTray, pickVisual, shapeWeight, trayFitsInSomeOrder } from '../../src/core/spawner';

const one = shapeById('um');

/** Tudo ocupado menos a coluna 7: so cabem pecas em pe, de 1 coluna. */
function onlyLastColumnFree(): Board {
  let b = createBoard();
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE - 1; c++) b = place(b, one, c, r, 0, [false]);
  return b;
}

/** Xadrez: so sobram celulas isoladas. */
function checkerboard(): Board {
  let b = createBoard();
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if ((r + c) % 2 === 0) b = place(b, one, c, r, 0, [false]);
  return b;
}

/** Encaixa a peca no primeiro lugar livre e limpa as fileiras, como a partida faria. */
function placeFirstFit(board: Board, shape: Shape): Board {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (canPlace(board, shape, c, r)) {
        const placed = place(board, shape, c, r, 0, Array<boolean>(shape.size).fill(false));
        return clearLines(placed, fullLines(placed)).board;
      }
    }
  }
  return board;
}

describe('gerador com semente', () => {
  test('a mesma semente produz a mesma sequencia', () => {
    const a = createRng(42);
    const b = createRng(42);
    expect([a(), a(), a(), a()]).toEqual([b(), b(), b(), b()]);
  });

  test('sementes diferentes produzem sequencias diferentes', () => {
    expect(createRng(1)()).not.toBe(createRng(2)());
  });

  test('os valores ficam entre 0 (inclusive) e 1 (exclusive)', () => {
    const rng = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('trayFitsInSomeOrder', () => {
  test('tres quadrados 3x3 cabem no tabuleiro vazio', () => {
    const q = shapeById('quadrado3');
    expect(trayFitsInSomeOrder(createBoard(), [q, q, q])).toBe(true);
  });

  test('acha a ordem em que uma peca so cabe depois de outra limpar uma fileira', () => {
    // a linha de 5 deitada so cabe depois que um 1x1 fecha e limpa uma fileira
    const shapes = [shapeById('linha5-h'), one, one];
    expect(trayFitsInSomeOrder(onlyLastColumnFree(), shapes)).toBe(true);
  });

  test('e falso quando nenhuma ordem encaixa as tres', () => {
    const shapes = [shapeById('linha5-h'), shapeById('linha5-h'), shapeById('quadrado3')];
    expect(trayFitsInSomeOrder(onlyLastColumnFree(), shapes)).toBe(false);
  });
});

describe('pesos das formas', () => {
  test('acima de 60% de ocupacao a peca de 1 a 3 celulas pesa o dobro', () => {
    for (const id of ['um', 'linha2-h', 'linha3-v', 'l-pequeno-0']) {
      const s = shapeById(id);
      expect(shapeWeight(s, 0.61), id).toBe(2 * shapeWeight(s, 0.6));
    }
  });

  test('a peca de 4 ou mais celulas nao muda de peso', () => {
    for (const id of ['quadrado2', 'linha5-h', 'quadrado3', 't-0']) {
      const s = shapeById(id);
      expect(shapeWeight(s, 0.9), id).toBe(shapeWeight(s, 0.1));
    }
  });
});

describe('lineCompleters', () => {
  test('acha as formas que fecham uma fileira', () => {
    // fileira 0 com 5 ocupadas: faltam 3 lado a lado
    const b = place(createBoard(), shapeById('linha5-h'), 0, 0, 0, Array<boolean>(5).fill(false));
    const ids = lineCompleters(b).map((s) => s.id);
    expect(ids).toContain('linha3-h');
    expect(ids).not.toContain('um');
    expect(ids).not.toContain('linha2-h');
  });

  test('devolve vazio quando nada fecha fileira', () => {
    expect(lineCompleters(createBoard())).toEqual([]);
  });
});

describe('nextTray', () => {
  test('entrega 3 pecas com tom de 0 a 3 e uma marca de laranja por celula', () => {
    const tray = nextTray(createBoard(), createRng(5), 1);
    expect(tray).toHaveLength(3);
    for (const p of tray) {
      expect(SHAPES).toContain(p.shape);
      expect([0, 1, 2, 3]).toContain(p.tone);
      expect(p.oranges).toHaveLength(p.shape.size);
      expect(p.visuals).toHaveLength(p.shape.size);
    }
  });

  test('a mesma semente e o mesmo tabuleiro dao a mesma bandeja', () => {
    const a = nextTray(createBoard(), createRng(99), 3);
    const b = nextTray(createBoard(), createRng(99), 3);
    expect(a).toEqual(b);
  });

  test('nas bandejas 1 a 10 as tres pecas cabem em alguma ordem, em 30 partidas', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rng = createRng(seed);
      let board = createBoard();
      for (let n = 1; n <= 10; n++) {
        const tray = nextTray(board, rng, n);
        expect(trayFitsInSomeOrder(board, tray.map((p) => p.shape)), `semente ${seed}, bandeja ${n}`).toBe(true);
        for (const p of tray) board = placeFirstFit(board, p.shape);
      }
    }
  });

  test('com o tabuleiro quase cheio, a bandeja 5 ainda cabe em alguma ordem', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const board = onlyLastColumnFree();
      const tray = nextTray(board, createRng(seed), 5);
      expect(trayFitsInSomeOrder(board, tray.map((p) => p.shape)), `semente ${seed}`).toBe(true);
    }
  });

  test('da bandeja 11 em diante pelo menos uma peca cabe', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const board = checkerboard();
      const tray = nextTray(board, createRng(seed), 11);
      expect(tray.some((p) => fitsAnywhere(board, p.shape)), `semente ${seed}`).toBe(true);
    }
  });

  test('cerca de 1 em cada 8 capivaras nasce com laranja', () => {
    const rng = createRng(123);
    let cells = 0;
    let oranges = 0;
    for (let i = 0; i < 400; i++) {
      for (const p of nextTray(createBoard(), rng, 20)) {
        cells += p.oranges.length;
        oranges += p.oranges.filter(Boolean).length;
      }
    }
    expect(oranges / cells).toBeGreaterThan(0.09);
    expect(oranges / cells).toBeLessThan(0.16);
  });

  test('capivara com laranja nunca usa visual do bando, e o sorteio dela nao gasta o gerador', () => {
    const rng = createRng(77);
    const before = rng.state();
    for (let i = 0; i < 50; i++) expect(pickVisual(true, rng)).toBeNull();
    expect(rng.state()).toBe(before);
  });

  test('das capivaras sem laranja, cerca de 1 em cada 3 usa um visual, repartido entre as vagas do bando', () => {
    const rng = createRng(321);
    const perSlot = Array<number>(VISUAL_SLOTS).fill(0);
    let plain = 0;
    for (let i = 0; i < 400; i++) {
      for (const p of nextTray(createBoard(), rng, 20)) {
        p.visuals.forEach((visual, k) => {
          if (p.oranges[k]) {
            expect(visual).toBeNull();
            return;
          }
          plain++;
          if (visual !== null) perSlot[visual]++;
        });
      }
    }
    const dressed = perSlot.reduce((a, b) => a + b, 0);
    expect(Math.abs(dressed / plain - VISUAL_CHANCE)).toBeLessThan(0.04);
    for (const n of perSlot) expect(Math.abs(n / dressed - 1 / VISUAL_SLOTS)).toBeLessThan(0.05);
  });

  test('uma peca que fecha fileira aparece em bem mais bandejas do que por acaso', () => {
    // fileira 0 com 3 ocupadas: so a linha de 5 deitada fecha. Por acaso ela viria em ~11% das bandejas;
    // com a regra dos 25% deve vir em ~33%.
    const board = place(createBoard(), shapeById('linha3-h'), 0, 0, 0, [false, false, false]);
    expect(lineCompleters(board).map((s) => s.id)).toEqual(['linha5-h']);
    const rng = createRng(2026);
    let withCompleter = 0;
    const total = 600;
    for (let i = 0; i < total; i++) {
      if (nextTray(board, rng, 20).some((p) => p.shape.id === 'linha5-h')) withCompleter++;
    }
    expect(withCompleter / total).toBeGreaterThan(0.24);
  });
});

describe('retomar o gerador', () => {
  test('createRng(rng.state()) continua a sequencia de onde parou', () => {
    const a = createRng(314);
    a();
    a();
    const resumed = createRng(a.state());
    expect([resumed(), resumed(), resumed()]).toEqual([a(), a(), a()]);
  });
});
