import { describe, expect, test } from 'vitest';
import { SIZE, canPlace, createBoard, fitsAnywhere, fullestLines, occupancy, place, type Board } from '../../src/core/board';
import { Game, type GameSnapshot, type Move } from '../../src/core/game';
import { shapeById } from '../../src/core/pieces';
import { createRng } from '../../src/core/rng';
import { fittingTray, trayFitsInSomeOrder, type Piece } from '../../src/core/spawner';

const one = shapeById('um');
const piece = (id: string, tone = 0): Piece => {
  const shape = shapeById(id);
  return { shape, tone, oranges: Array<boolean>(shape.size).fill(false), visuals: Array<number | null>(shape.size).fill(null), friends: Array<number | null>(shape.size).fill(null) };
};

/** Tabuleiro a partir de um desenho: `#` capivara, `o` capivara com laranja, `a` capivara com o amigo 4, `.` vazio. */
function boardFrom(rows: string[]): Board {
  let b = createBoard();
  rows.forEach((line, r) => {
    [...line].forEach((ch, c) => {
      if (ch === '.') return;
      b = place(b, one, c, r, 1, [ch === 'o'], [null], [ch === 'a' ? 4 : null]);
    });
  });
  return b;
}

/** Xadrez com as fileiras 2 e 5 quase cheias: nenhuma peca de 2 casas cabe. */
const STUCK = boardFrom([
  '#.#.#.#.',
  '.#.#.#.#',
  '#o###a#.',
  '.#.#.#.#',
  '#.#.#.#.',
  '.####o##',
  '#.#.#.#.',
  '.#.#.#.#',
]);
const STUCK_TRAY = [piece('quadrado2'), null, piece('linha2-h')];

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

const stuckGame = (extra: Partial<GameSnapshot> = {}) =>
  Game.restore(snapshot({ board: STUCK, tray: STUCK_TRAY, over: true, score: 2340, combo: 2, dry: 1, oranges: 5, trayNumber: 14, ...extra }));

const shapesOf = (game: Game) => game.tray.map((p) => p!.shape);
const reload = (game: Game) => Game.restore(JSON.parse(JSON.stringify(game.snapshot())) as GameSnapshot);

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

describe('as fileiras e colunas mais cheias', () => {
  test('escolhe as 2 mais cheias entre as 16, sejam fileiras ou colunas', () => {
    const b = boardFrom([
      '#.......',
      '#.......',
      '######..',
      '#.......',
      '#.......',
      '#.......',
      '#.......',
      '........',
    ]);
    // a coluna 0 tem 7 e a fileira 2 tem 6
    expect(fullestLines(b, 2)).toEqual({ rows: [2], cols: [0] });
    expect(fullestLines(b, 1)).toEqual({ rows: [], cols: [0] });
  });

  test('no empate vem a fileira antes da coluna e a de menor numero antes', () => {
    expect(fullestLines(STUCK, 2)).toEqual({ rows: [2, 5], cols: [] });
    const even = boardFrom(['##......', '##......', '........', '........', '........', '........', '........', '........']);
    expect(fullestLines(even, 2)).toEqual({ rows: [0, 1], cols: [] });
    expect(fullestLines(even, 3)).toEqual({ rows: [0, 1], cols: [0] });
  });

  test('linha vazia nao entra', () => {
    expect(fullestLines(createBoard(), 2)).toEqual({ rows: [], cols: [] });
    expect(fullestLines(boardFrom(['#.......']), 2)).toEqual({ rows: [0], cols: [0] });
  });
});

describe('bandeja das ajudas', () => {
  test('as 3 pecas cabem de verdade, em alguma ordem, em tabuleiros de partidas corridas', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const g = new Game(seed);
      const rng = createRng(seed + 500);
      for (let i = 0; i < 400 && !g.over; i++) {
        playAnyLegalMove(g, rng);
        if (i % 5 !== 0) continue;
        const tray = fittingTray(g.board, createRng(seed * 1000 + i));
        expect(tray).toHaveLength(3);
        expect(trayFitsInSomeOrder(g.board, tray.map((p) => p.shape)), `semente ${seed}, jogada ${i}`).toBe(true);
      }
    }
  });

  test('em tabuleiro apertado, so com buracos de 1 casa, as 3 pecas ainda cabem', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const tray = fittingTray(STUCK, createRng(seed));
      expect(trayFitsInSomeOrder(STUCK, tray.map((p) => p.shape)), `semente ${seed}`).toBe(true);
    }
  });
});

describe('troca de bandeja', () => {
  test('troca a bandeja inteira por 3 pecas que cabem e nao mexe no resto', () => {
    const board = boardFrom(['###.....', '........', '..##....']);
    const g = Game.restore(snapshot({ board, tray: [piece('quadrado3'), null, piece('linha5-h')], score: 870, combo: 3, dry: 2, oranges: 4, trayNumber: 20, rngState: 77 }));
    expect(g.swapTray()).toBe(true);
    expect(g.tray.every((p) => p !== null)).toBe(true);
    expect(trayFitsInSomeOrder(g.board, shapesOf(g))).toBe(true);
    expect(g.board).toEqual(board);
    expect([g.score, g.combo, g.dry, g.oranges, g.trayNumber, g.over]).toEqual([870, 3, 2, 4, 20, false]);
    expect(g.moves).toHaveLength(0);
    expect(g.revived).toBe(false);
  });

  test('vale mesmo depois da bandeja 10, em que a bandeja comum so garante 1 peca', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const g = new Game(seed);
      const rng = createRng(seed + 40);
      for (let i = 0; i < 400 && !g.over; i++) {
        playAnyLegalMove(g, rng);
        if (g.over || i % 7 !== 0) continue;
        expect(g.swapTray()).toBe(true);
        expect(trayFitsInSomeOrder(g.board, shapesOf(g)), `semente ${seed}, jogada ${i}`).toBe(true);
        expect(g.over).toBe(false);
      }
    }
  });

  test('partida acabada nao troca', () => {
    const g = stuckGame();
    const before = g.snapshot();
    expect(g.swapTray()).toBe(false);
    expect(g.snapshot()).toEqual(before);
  });

  test('o amigo que estava na bandeja trocada passa para a nova', () => {
    const rider: Piece = { ...piece('linha3-h'), friends: [null, 7, null] };
    const g = Game.restore(snapshot({ tray: [piece('um'), rider, null], rngState: 5 }));
    expect(g.swapTray()).toBe(true);
    const friends = g.tray.flatMap((p) => p!.friends).filter((f) => f !== null);
    expect(friends).toEqual([7]);
    // o amigo nunca fica com quem carrega laranja, e a capivara dele fica sem acessorio
    for (const p of g.tray) p!.friends.forEach((f, i) => f !== null && expect([p!.oranges[i], p!.visuals[i]]).toEqual([false, null]));
  });

  test('a troca fica na partida salva: recarregar nao sorteia de novo e a partida segue igual', () => {
    const a = new Game(21);
    const rngA = createRng(4);
    for (let i = 0; i < 9; i++) playAnyLegalMove(a, rngA);
    // antes da troca: quem recarrega e troca recebe a mesma bandeja de quem nao recarregou
    const b = reload(a);
    a.swapTray();
    b.swapTray();
    expect(b.snapshot()).toEqual(a.snapshot());
    // depois da troca: recarregar traz a bandeja trocada, e as partidas continuam iguais
    const c = reload(a);
    expect(c.tray).toEqual(a.tray);
    const rngC = createRng(8);
    const rngA2 = createRng(8);
    for (let i = 0; i < 15; i++) {
      playAnyLegalMove(a, rngA2);
      playAnyLegalMove(c, rngC);
    }
    expect(c.snapshot()).toEqual(a.snapshot());
  });
});

describe('reviver', () => {
  test('so e oferecido com a partida acabada', () => {
    const g = new Game(3);
    expect(g.canRevive()).toBe(false);
    expect(g.revive()).toBeNull();
    expect(g.revived).toBe(false);
    expect(stuckGame().canRevive()).toBe(true);
  });

  test('limpa as 2 mais cheias, troca a bandeja por 3 pecas que cabem e a partida continua', () => {
    const g = stuckGame();
    const result = g.revive()!;
    expect(result.lines).toEqual({ rows: [2, 5], cols: [] });
    expect(result.cleared).toHaveLength(14);
    expect(g.board[2].every((c) => c === null)).toBe(true);
    expect(g.board[5].every((c) => c === null)).toBe(true);
    // o resto do tabuleiro fica onde estava
    expect(occupancy(g.board)).toBe((32 - 8) / 64);
    expect(g.tray.every((p) => p !== null)).toBe(true);
    expect(trayFitsInSomeOrder(g.board, shapesOf(g))).toBe(true);
    expect(g.over).toBe(false);
    expect(g.revived).toBe(true);
  });

  test('nao da pontos nem mexe no combo; laranjas e amigos das capivaras limpas sao coletados', () => {
    const g = stuckGame();
    const result = g.revive()!;
    expect([g.score, g.combo, g.dry, g.trayNumber]).toEqual([2340, 2, 1, 14]);
    expect(result.orangesGained).toBe(2);
    expect(g.oranges).toBe(7);
    expect(result.cleared.filter((c) => c.friend !== null).map((c) => [c.col, c.row, c.friend])).toEqual([[5, 2, 4]]);
    expect(g.moves).toHaveLength(0);
  });

  test('vale 1 vez por partida', () => {
    const g = stuckGame();
    expect(g.revive()).not.toBeNull();
    // a partida acaba de novo
    const again = Game.restore({ ...g.snapshot(), board: STUCK, tray: STUCK_TRAY, over: true });
    expect(again.revived).toBe(true);
    expect(again.canRevive()).toBe(false);
    const before = again.snapshot();
    expect(again.revive()).toBeNull();
    expect(again.snapshot()).toEqual(before);
    // partida nova pode reviver de novo
    expect(new Game(9).revived).toBe(false);
  });

  test('o reviver fica na partida salva; partida salva antes das ajudas abre sem ele usado', () => {
    const g = stuckGame();
    g.revive();
    const resumed = reload(g);
    expect(resumed.revived).toBe(true);
    expect(resumed.snapshot()).toEqual(g.snapshot());
    expect(resumed.over).toBe(false);

    const old = JSON.parse(JSON.stringify(stuckGame().snapshot()));
    delete old.revived;
    const opened = Game.restore(old);
    expect(opened.revived).toBe(false);
    expect(opened.canRevive()).toBe(true);
  });

  test('o amigo da bandeja que nao coube passa para a bandeja nova', () => {
    const rider: Piece = { ...piece('quadrado2'), friends: [null, null, 9, null] };
    const g = stuckGame({ tray: [rider, null, null] });
    g.revive();
    expect(g.tray.flatMap((p) => p!.friends).filter((f) => f !== null)).toEqual([9]);
  });

  test('em partidas corridas ate o fim, o reviver sempre pode ser oferecido e devolve uma partida jogavel', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const g = new Game(seed);
      const rng = createRng(seed + 77);
      for (let i = 0; i < 3000 && !g.over; i++) playAnyLegalMove(g, rng);
      expect(g.over, `semente ${seed}`).toBe(true);
      const score = g.score;
      expect(g.canRevive()).toBe(true);
      const result = g.revive()!;
      expect(result.lines.rows.length + result.lines.cols.length).toBe(2);
      expect(g.over).toBe(false);
      expect(g.score).toBe(score);
      expect(trayFitsInSomeOrder(g.board, shapesOf(g))).toBe(true);
      // "cabem" e em alguma ordem: uma peca pode so caber depois que outra limpa uma fileira, mas ao menos 1 cabe ja
      expect(g.tray.some((p) => p !== null && fitsAnywhere(g.board, p.shape))).toBe(true);
      expect(playAnyLegalMove(g, rng)).toBe(true);
    }
  });
});
