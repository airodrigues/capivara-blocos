import { describe, expect, test } from 'vitest';
import { SIZE, canPlace, clearLines, createBoard, fullLines, place, type Board } from '../../src/core/board';
import { Game, replay, type GameSnapshot, type Move } from '../../src/core/game';
import { shapeById } from '../../src/core/pieces';
import { createRng } from '../../src/core/rng';
import { FIRST_FRIEND_TRAY, FRIEND_COUNT, FRIEND_GAP_TRAYS, friendForTray, nextTray, seatFriend, type Piece } from '../../src/core/spawner';

const one = shapeById('um');
const piece = (id: string, tone = 0, oranges?: boolean[]): Piece => {
  const shape = shapeById(id);
  return {
    shape,
    tone,
    oranges: oranges ?? Array<boolean>(shape.size).fill(false),
    visuals: Array<number | null>(shape.size).fill(null),
    friends: Array<number | null>(shape.size).fill(null),
  };
};

function rowWithGap(board: Board, row: number, gapCol: number): Board {
  let b = board;
  for (let c = 0; c < SIZE; c++) if (c !== gapCol) b = place(b, one, c, row, 1, [false]);
  return b;
}

function snapshot(over: Partial<GameSnapshot>): GameSnapshot {
  return {
    seed: 1,
    rngState: 1,
    board: createBoard(),
    tray: [piece('um'), piece('um'), piece('um')],
    score: 0,
    combo: 0,
    dry: 0,
    oranges: 0,
    trayNumber: 1,
    over: false,
    moves: [],
    ...over,
  };
}

function playAnyLegalMove(game: Game, rng: () => number): boolean {
  const options: Move[] = [];
  game.tray.forEach((p, i) => {
    if (!p) return;
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (canPlace(game.board, p.shape, c, r)) options.push({ tray: i, col: c, row: r });
  });
  if (options.length === 0) return false;
  const m = options[Math.floor(rng() * options.length)];
  return game.play(m.tray, m.col, m.row) !== null;
}

/** As bandejas, de 1 a `upTo`, em que chega um amigo na partida dessa semente. */
function friendTrays(seed: number, upTo: number): number[] {
  const trays: number[] = [];
  for (let n = 1; n <= upTo; n++) if (friendForTray(seed, n)) trays.push(n);
  return trays;
}

const friendsIn = (pieces: (Piece | null)[]) => pieces.flatMap((p) => (p ? p.friends.filter((f) => f !== null) : []));

describe('agenda dos amigos', () => {
  test('a mesma semente da a mesma agenda, e a bandeja 1 nunca traz amigo', () => {
    for (let seed = 1; seed <= 50; seed++) {
      expect(friendForTray(seed, 1)).toBeNull();
      for (let n = 1; n <= 40; n++) expect(friendForTray(seed, n)).toEqual(friendForTray(seed, n));
    }
  });

  test('cerca de 1 por partida: o primeiro chega entre a bandeja 2 e a 6, e so um nesse comeco', () => {
    const firsts = new Set<number>();
    for (let seed = 1; seed <= 300; seed++) {
      const early = friendTrays(seed, FIRST_FRIEND_TRAY.max);
      expect(early, `semente ${seed}`).toHaveLength(1);
      expect(early[0]).toBeGreaterThanOrEqual(FIRST_FRIEND_TRAY.min);
      firsts.add(early[0]);
    }
    // todas as bandejas do intervalo sao sorteadas
    expect(firsts.size).toBe(FIRST_FRIEND_TRAY.max - FIRST_FRIEND_TRAY.min + 1);
  });

  test('em partida longa, o amigo seguinte chega de 12 a 18 bandejas depois do anterior', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const trays = friendTrays(seed, 80);
      expect(trays.length).toBeGreaterThanOrEqual(4);
      for (let i = 1; i < trays.length; i++) {
        const gap = trays[i] - trays[i - 1];
        expect(gap).toBeGreaterThanOrEqual(FRIEND_GAP_TRAYS.min);
        expect(gap).toBeLessThanOrEqual(FRIEND_GAP_TRAYS.max);
      }
    }
  });

  test('o amigo e um dos 12, todos aparecem e o sorteio da capivara fica entre 0 e 1', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 400; seed++) {
      const ride = friendForTray(seed, friendTrays(seed, FIRST_FRIEND_TRAY.max)[0])!;
      expect(Number.isInteger(ride.friend)).toBe(true);
      expect(ride.friend).toBeGreaterThanOrEqual(0);
      expect(ride.friend).toBeLessThan(FRIEND_COUNT);
      expect(ride.pick).toBeGreaterThanOrEqual(0);
      expect(ride.pick).toBeLessThan(1);
      seen.add(ride.friend);
    }
    expect(seen.size).toBe(FRIEND_COUNT);
  });
});

describe('amigo na bandeja', () => {
  test('sem amigo agendado, nenhuma capivara da bandeja leva amigo', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const tray = nextTray(createBoard(), createRng(seed), 3);
      for (const p of tray) expect(p.friends).toEqual(p.shape.cells.map(() => null));
    }
  });

  test('com amigo agendado, uma capivara so leva o amigo: sem laranja e sem acessorio', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const tray = nextTray(createBoard(), createRng(seed), 3, { friend: seed % FRIEND_COUNT, pick: (seed % 10) / 10 });
      expect(friendsIn(tray)).toEqual([seed % FRIEND_COUNT]);
      for (const p of tray) {
        p.friends.forEach((friend, i) => {
          if (friend === null) return;
          expect(p.oranges[i]).toBe(false);
          expect(p.visuals[i]).toBeNull();
        });
      }
    }
  });

  test('o amigo nao gasta o gerador das pecas: formas, tons e laranjas sao os mesmos com ou sem ele', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rngA = createRng(seed);
      const rngB = createRng(seed);
      const plain = nextTray(createBoard(), rngA, 3);
      const withFriend = nextTray(createBoard(), rngB, 3, { friend: 4, pick: 0.5 });
      expect(withFriend.map((p) => [p.shape.id, p.tone, p.oranges])).toEqual(plain.map((p) => [p.shape.id, p.tone, p.oranges]));
      expect(rngB.state()).toBe(rngA.state());
    }
  });

  test('o sorteio escolhe entre as capivaras sem laranja, da primeira a ultima', () => {
    const pieces = () => [piece('linha3-h', 0, [true, false, false]), piece('um', 0, [true]), piece('linha2-v')];
    const seatOf = (pick: number) => {
      const tray = pieces();
      seatFriend(tray, { friend: 7, pick });
      return tray.map((p) => p.friends);
    };
    expect(seatOf(0)).toEqual([[null, 7, null], [null], [null, null]]);
    expect(seatOf(0.3)).toEqual([[null, null, 7], [null], [null, null]]);
    expect(seatOf(0.999)).toEqual([[null, null, null], [null], [null, 7]]);
  });

  test('o amigo toma o lugar do acessorio da capivara dele', () => {
    const tray = [{ ...piece('um'), visuals: [2] }];
    seatFriend(tray, { friend: 3, pick: 0 });
    expect(tray[0].friends).toEqual([3]);
    expect(tray[0].visuals).toEqual([null]);
  });

  test('se todas as capivaras da bandeja carregam laranja, o amigo nao vem', () => {
    const tray = [piece('um', 0, [true]), piece('linha2-h', 0, [true, true])];
    seatFriend(tray, { friend: 3, pick: 0.5 });
    expect(friendsIn(tray)).toEqual([]);
  });
});

describe('amigo na partida', () => {
  test('a partida entrega o amigo na bandeja da agenda, e so nela', () => {
    let arrived = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const g = new Game(seed);
      const rng = createRng(seed + 500);
      let seenTray = 0;
      for (let i = 0; i < 80 && !g.over; i++) {
        if (g.trayNumber !== seenTray && g.tray.every((p) => p !== null)) {
          seenTray = g.trayNumber;
          const expected = friendForTray(seed, seenTray) ? 1 : 0;
          expect(friendsIn(g.tray), `semente ${seed}, bandeja ${seenTray}`).toHaveLength(expected);
          arrived += expected;
        }
        playAnyLegalMove(g, rng);
      }
    }
    // jogando ao acaso algumas partidas acabam antes de o amigo chegar; na maioria ele chega
    expect(arrived).toBeGreaterThanOrEqual(10);
  });

  test('o amigo vai da peca para o tabuleiro, volta do snapshot e sai em `cleared` quando a celula e limpa', () => {
    const rider: Piece = { ...piece('linha3-h', 2), friends: [null, 5, null] };
    const g = Game.restore(snapshot({ board: rowWithGap(createBoard(), 0, 7), tray: [rider, { ...piece('um'), friends: [9] }, piece('um')] }));
    const first = g.play(0, 1, 4)!;
    expect(first.placed.map((c) => c.friend)).toEqual([null, 5, null]);
    expect(first.cleared).toEqual([]);
    expect(g.board[4].slice(1, 4).map((c) => c?.friend)).toEqual([null, 5, null]);

    const resumed = Game.restore(JSON.parse(JSON.stringify(g.snapshot())));
    expect(resumed.board[4][2]?.friend).toBe(5);
    expect(resumed.tray[1]?.friends).toEqual([9]);
    // a capivara que fecha a fileira sai dela com o amigo: e a coleta
    const second = resumed.play(1, 7, 0)!;
    expect(second.cleared.filter((c) => c.friend !== null).map((c) => [c.col, c.row, c.friend])).toEqual([[7, 0, 9]]);
    // o amigo que ficou fora da fileira limpa continua no tabuleiro
    expect(resumed.board[4][2]?.friend).toBe(5);
  });

  test('place e clearLines levam o amigo de cada capivara', () => {
    let b = place(createBoard(), shapeById('linha3-h'), 0, 0, 1, [false, false, false], [], [null, 11, null]);
    expect(b[0].slice(0, 3).map((c) => c?.friend)).toEqual([null, 11, null]);
    b = place(b, shapeById('linha5-h'), 3, 0, 1, Array<boolean>(5).fill(false));
    expect(clearLines(b, fullLines(b)).cleared.map((c) => c.friend)).toEqual([null, 11, null, null, null, null, null, null]);
  });

  test('partida salva antes de existirem os amigos, ou com amigo que nao existe, abre sem amigo', () => {
    const old = JSON.parse(JSON.stringify(snapshot({ board: rowWithGap(createBoard(), 3, 7), tray: [piece('linha3-h'), piece('um'), piece('um')] })));
    for (const cell of old.board[3]) if (cell) delete cell.friend;
    old.board[3][0].friend = FRIEND_COUNT;
    old.board[3][1].friend = -1;
    old.board[3][2].friend = 1.5;
    old.board[3][3].friend = 'sapo';
    delete old.tray[0].friends;
    old.tray[1].friends = [99];
    const g = Game.restore(old);
    expect(g.board[3].slice(0, 7).map((c) => c?.friend)).toEqual(Array(7).fill(null));
    expect(g.tray[0]?.friends).toEqual([null, null, null]);
    expect(g.tray[1]?.friends).toEqual([null]);
  });

  test('reexecutar a semente com as mesmas jogadas traz os mesmos amigos nos mesmos lugares', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const g = new Game(seed);
      const rng = createRng(seed + 1000);
      for (let i = 0; i < 40 && !g.over; i++) playAnyLegalMove(g, rng);
      const again = replay(seed, g.moves);
      expect(again.board).toEqual(g.board);
      expect(again.tray).toEqual(g.tray);
    }
  });
});

describe('laranjinhas do amigo repetido', () => {
  test('entram no contador da partida e ficam guardadas com ela', () => {
    const g = Game.restore(snapshot({ oranges: 3 }));
    g.grantOranges(15);
    expect(g.oranges).toBe(18);
    expect(Game.restore(JSON.parse(JSON.stringify(g.snapshot()))).oranges).toBe(18);
  });

  test('quantia que nao e inteiro positivo nao muda nada', () => {
    const g = Game.restore(snapshot({ oranges: 3 }));
    for (const amount of [0, -15, 1.5, Number.NaN]) g.grantOranges(amount);
    expect(g.oranges).toBe(3);
  });
});
