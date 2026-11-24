import { describe, expect, test } from 'vitest';
import { SIZE, canPlace, createBoard, place, type Board } from '../../src/core/board';
import { Game, replay, type GameSnapshot, type Move } from '../../src/core/game';
import { shapeById } from '../../src/core/pieces';
import { createRng } from '../../src/core/rng';
import { dailyTray, friendForTray, nextTray, type Piece } from '../../src/core/spawner';

/** Uma jogada qualquer que cabe, escolhida pelo sorteio `rng`. */
function playAny(game: Game, rng: () => number): boolean {
  const options: Move[] = [];
  game.tray.forEach((p, i) => {
    if (!p) return;
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (canPlace(game.board, p.shape, c, r)) options.push({ tray: i, col: c, row: r });
  });
  if (options.length === 0) return false;
  const m = options[Math.floor(rng() * options.length)];
  return game.play(m.tray, m.col, m.row) !== null;
}

/** O que importa numa bandeja: forma, tom, laranjas, visuais e amigos de cada peca. */
const look = (tray: (Piece | null)[]) => tray.map((p) => (p ? { id: p.shape.id, tone: p.tone, oranges: p.oranges, visuals: p.visuals, friends: p.friends } : null));

/** Joga ate o fim (ou ate `limit` jogadas) e guarda cada bandeja nova pelo numero dela. */
function traysSeen(game: Game, rng: () => number, limit = 400): Map<number, ReturnType<typeof look>> {
  const seen = new Map<number, ReturnType<typeof look>>([[1, look(game.tray)]]);
  for (let i = 0; i < limit && !game.over; i++) {
    const before = game.trayNumber;
    playAny(game, rng);
    if (game.trayNumber !== before) seen.set(game.trayNumber, look(game.tray));
  }
  return seen;
}

/** Tabuleiro cheio, menos a casa (0, 0): so cabe peca de 1. */
function almostFull(): Board {
  let b = createBoard();
  const one = shapeById('um');
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (r + c > 0 && (r % 2 === 0 || c % 2 === 0)) b = place(b, one, c, r, 0, [false]);
  return b;
}

describe('bandeja do Banho do Dia', () => {
  // Gravado em 2026-11-24 (laranja em 1 de cada 10). O servidor refaz o Banho com o mesmo nucleo: se isto mudar, um
  // Banho jogado na versao antiga deixa de conferir, entao cliente e servidor precisam ser publicados juntos.
  // Mudar a chance de laranja muda tambem as formas, porque a capivara sem laranja gasta o sorteio do visual.
  test('as bandejas de um dia sao as gravadas: o sorteio do Banho nao mudou sem querer', () => {
    const ids = (k: number) => dailyTray(12345, k).map((p) => `${p.shape.id}/${p.oranges.map((o) => (o ? 1 : 0)).join('')}`).join(' ');
    expect([1, 2, 3, 4, 5].map(ids)).toEqual([
      'l-grande-3/00000 linha2-v/11 l-pequeno-3/010',
      's-v/0000 l-pequeno-2/000 quadrado3/000000000',
      't-0/0001 z-h/0000 t-2/0000',
      'linha5-v/00000 linha4-v/0000 linha2-v/01',
      'l-grande-3/00000 um/0 linha2-v/00',
    ]);
  });

  test('a mesma semente e o mesmo numero dao sempre a mesma bandeja', () => {
    for (const k of [1, 2, 7, 30]) expect(look(dailyTray(20261123, k))).toEqual(look(dailyTray(20261123, k)));
  });

  test('bandejas diferentes no mesmo dia e dias diferentes trazem pecas diferentes', () => {
    const day = Array.from({ length: 12 }, (_, k) => JSON.stringify(look(dailyTray(555, k + 1))));
    expect(new Set(day).size).toBeGreaterThan(10);
    const firsts = Array.from({ length: 12 }, (_, s) => JSON.stringify(look(dailyTray(1000 + s, 1))));
    expect(new Set(firsts).size).toBeGreaterThan(10);
  });

  test('3 pecas, cada uma com uma marca por capivara', () => {
    for (let k = 1; k <= 40; k++) {
      const tray = dailyTray(77, k);
      expect(tray).toHaveLength(3);
      for (const p of tray) {
        expect(p.oranges).toHaveLength(p.shape.size);
        expect(p.visuals).toHaveLength(p.shape.size);
        expect(p.friends).toHaveLength(p.shape.size);
      }
    }
  });

  test('o amigo chega na bandeja da agenda, como no Classico', () => {
    const seed = 4242;
    for (let k = 1; k <= 40; k++) {
      const friends = dailyTray(seed, k).flatMap((p) => p.friends.filter((f) => f !== null));
      const ride = friendForTray(seed, k);
      if (!ride) {
        expect(friends).toEqual([]);
        continue;
      }
      // so falta o amigo se todas as capivaras da bandeja levarem laranja
      const seats = dailyTray(seed, k).flatMap((p) => p.oranges.filter((o) => !o));
      expect(friends).toEqual(seats.length > 0 ? [ride.friend] : []);
    }
  });
});

describe('partida do Banho do Dia', () => {
  test('dois jogadores no mesmo dia, jogando diferente, recebem as mesmas bandejas', () => {
    // varias sementes: com jogadas sorteadas, uma partida pode acabar cedo e mostrar poucas bandejas
    let longest = 0;
    for (let seed = 98765; seed < 98775; seed++) {
      const ga = new Game(seed, 'banho');
      const gb = new Game(seed, 'banho');
      const a = traysSeen(ga, createRng(1));
      const b = traysSeen(gb, createRng(2));
      const shared = [...a.keys()].filter((k) => b.has(k));
      longest = Math.max(longest, shared.length);
      for (const k of shared) expect(b.get(k), `semente ${seed}, bandeja ${k}`).toEqual(a.get(k));
      // e as jogadas foram mesmo diferentes: os tabuleiros nao sao iguais
      expect(JSON.stringify(ga.moves.slice(0, 6))).not.toBe(JSON.stringify(gb.moves.slice(0, 6)));
    }
    expect(longest).toBeGreaterThan(3);
  });

  test('o tabuleiro nao muda a bandeja: e a da agenda do dia', () => {
    const g = new Game(31, 'banho');
    expect(look(g.tray)).toEqual(look(dailyTray(31, 1)));
    const rng = createRng(3);
    while (g.trayNumber < 4 && !g.over) playAny(g, rng);
    if (!g.over) expect(look(g.tray)).toEqual(look(dailyTray(31, g.trayNumber)));
  });

  test('o Classico continua com o gerador que olha o tabuleiro', () => {
    const g = new Game(31);
    expect(g.mode).toBe('classico');
    expect(look(g.tray)).toEqual(look(nextTray(createBoard(), createRng(31), 1, friendForTray(31, 1))));
  });

  test('reexecutar a semente com as mesmas jogadas reproduz o Banho', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const g = new Game(seed * 131, 'banho');
      const rng = createRng(seed + 50);
      for (let i = 0; i < 80 && !g.over; i++) playAny(g, rng);
      const again = replay(g.seed, g.moves, 'banho');
      expect(again.score, `semente ${seed}`).toBe(g.score);
      expect(again.oranges).toBe(g.oranges);
      expect(again.board).toEqual(g.board);
      expect(again.over).toBe(g.over);
      expect(again.mode).toBe('banho');
    }
  });

  test('salvar e retomar mantem o modo; partida salva sem o campo e do Classico', () => {
    const g = new Game(12, 'banho');
    playAny(g, createRng(9));
    const saved = JSON.parse(JSON.stringify(g.snapshot())) as GameSnapshot;
    expect(saved.mode).toBe('banho');
    const resumed = Game.restore(saved);
    expect(resumed.mode).toBe('banho');
    // continua igual a quem nao parou
    const rngA = createRng(4);
    const rngB = createRng(4);
    for (let i = 0; i < 15; i++) {
      playAny(resumed, rngA);
      playAny(g, rngB);
    }
    expect(resumed.snapshot()).toEqual(g.snapshot());

    delete saved.mode;
    expect(Game.restore(saved).mode).toBe('classico');
    expect(Game.restore({ ...saved, mode: 'qualquer' as never }).mode).toBe('classico');
  });

  test('sem ajudas: troca, chuveirada e reviver dizem que nao podem e nao mudam nada', () => {
    const playing = new Game(5, 'banho');
    playAny(playing, createRng(1));
    const before = JSON.stringify(playing.snapshot());
    expect(playing.canSwapTray()).toBe(false);
    expect(playing.swapTray()).toBe(false);
    const filled = playing.board.flatMap((row, r) => row.flatMap((cell, c) => (cell ? [{ c, r }] : [])))[0];
    expect(playing.canShower(filled.c, filled.r)).toBe(false);
    expect(playing.shower(filled.c, filled.r)).toBeNull();
    expect(JSON.stringify(playing.snapshot())).toBe(before);

    // fim de partida que o Classico deixaria reviver
    const stuck = (mode: 'banho' | 'classico') =>
      Game.restore({
        seed: 1, rngState: 1, board: almostFull(), tray: [{ shape: shapeById('quadrado3'), tone: 0, oranges: Array(9).fill(false), visuals: Array(9).fill(null), friends: Array(9).fill(null) }, null, null],
        score: 900, combo: 0, dry: 0, oranges: 0, trayNumber: 9, over: true, moves: [], mode,
      });
    expect(stuck('classico').canRevive()).toBe(true);
    const over = stuck('banho');
    expect(over.canRevive()).toBe(false);
    expect(over.revive()).toBeNull();
    expect(over.over).toBe(true);
  });
});
