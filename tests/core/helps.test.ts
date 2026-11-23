import { describe, expect, test } from 'vitest';
import { SIZE, canPlace, clearArea, createBoard, fitsAnywhere, fullestLines, occupancy, place, showerArea, type Board } from '../../src/core/board';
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

describe('area da chuveirada', () => {
  test('sao as 9 casas em volta da casa tocada', () => {
    expect(showerArea(3, 4)).toEqual({ col: 2, row: 3, size: 3 });
    expect(showerArea(1, 1)).toEqual({ col: 0, row: 0, size: 3 });
    expect(showerArea(6, 6)).toEqual({ col: 5, row: 5, size: 3 });
  });

  test('na beira e no canto a area e empurrada para dentro do tabuleiro', () => {
    expect(showerArea(0, 0)).toEqual({ col: 0, row: 0, size: 3 });
    expect(showerArea(7, 0)).toEqual({ col: 5, row: 0, size: 3 });
    expect(showerArea(0, 7)).toEqual({ col: 0, row: 5, size: 3 });
    expect(showerArea(7, 7)).toEqual({ col: 5, row: 5, size: 3 });
    expect(showerArea(4, 0)).toEqual({ col: 3, row: 0, size: 3 });
    expect(showerArea(7, 3)).toEqual({ col: 5, row: 2, size: 3 });
  });

  test('casa que nao existe nao tem area', () => {
    for (const [c, r] of [[-1, 3], [8, 3], [3, -1], [3, 8], [2.5, 3], [NaN, 0]]) expect(showerArea(c, r)).toBeNull();
  });

  test('limpar a area tira so as capivaras dela e devolve um tabuleiro novo', () => {
    const b = boardFrom(['###.....', '#o#.....', '##a#....', '...#....']);
    const { board, cleared } = clearArea(b, { col: 0, row: 0, size: 3 });
    expect(cleared).toHaveLength(9);
    expect(cleared.filter((c) => c.orange).map((c) => [c.col, c.row])).toEqual([[1, 1]]);
    expect(cleared.filter((c) => c.friend !== null).map((c) => [c.col, c.row, c.friend])).toEqual([[2, 2, 4]]);
    expect(board[2][3]).not.toBeNull();
    expect(board[3][3]).not.toBeNull();
    expect(occupancy(board)).toBe(2 / 64);
    // o tabuleiro de antes nao muda
    expect(occupancy(b)).toBe(11 / 64);
  });
});

describe('chuveirada', () => {
  const WET = boardFrom([
    '........',
    '..#o....',
    '..#a#...',
    '...#....',
    '........',
    '.....###',
    '.....#o#',
    '.....###',
  ]);
  const wetGame = (extra: Partial<GameSnapshot> = {}) =>
    Game.restore(snapshot({ board: WET, tray: [piece('quadrado2'), null, piece('linha3-h')], score: 1230, combo: 3, dry: 2, oranges: 6, trayNumber: 14, rngState: 99, ...extra }));

  test('tira as capivaras da area 3x3 em volta da casa tocada e deixa o resto onde estava', () => {
    const g = wetGame();
    const result = g.shower(3, 2)!;
    expect(result.lines).toEqual({ rows: [], cols: [] });
    expect(result.cleared.map((c) => [c.col, c.row])).toEqual([[2, 1], [3, 1], [2, 2], [3, 2], [4, 2], [3, 3]]);
    for (let r = 1; r <= 3; r++) for (let c = 2; c <= 4; c++) expect(g.board[r][c]).toBeNull();
    expect(occupancy(g.board)).toBe(9 / 64);
    expect(g.over).toBe(false);
  });

  test('nao da pontos, nao mexe no combo nem na bandeja; laranjas e amigos das capivaras limpas sao coletados', () => {
    const g = wetGame();
    const tray = g.snapshot().tray;
    const result = g.shower(3, 2)!;
    expect([g.score, g.combo, g.dry, g.trayNumber, g.revived]).toEqual([1230, 3, 2, 14, false]);
    expect(result.orangesGained).toBe(1);
    expect(g.oranges).toBe(7);
    expect(result.cleared.filter((c) => c.friend !== null).map((c) => [c.col, c.row, c.friend])).toEqual([[3, 2, 4]]);
    expect(g.snapshot().tray).toEqual(tray);
    expect(g.moves).toHaveLength(0);
  });

  test('no canto limpa a area empurrada para dentro', () => {
    const g = wetGame();
    expect(g.canShower(7, 7)).toBe(true);
    const result = g.shower(7, 7)!;
    expect(result.cleared).toHaveLength(9);
    expect(result.orangesGained).toBe(1);
    expect(occupancy(g.board)).toBe(6 / 64);
  });

  test('area sem capivara, casa que nao existe e partida acabada nao aceitam, e nada muda', () => {
    const g = wetGame();
    const before = g.snapshot();
    expect(g.canShower(0, 5)).toBe(false);
    expect(g.shower(0, 5)).toBeNull();
    expect(g.canShower(8, 2)).toBe(false);
    expect(g.shower(8, 2)).toBeNull();
    expect(g.shower(-1, 0)).toBeNull();
    expect(g.snapshot()).toEqual(before);

    const over = stuckGame();
    const stuck = over.snapshot();
    expect(over.canShower(3, 3)).toBe(false);
    expect(over.shower(3, 3)).toBeNull();
    expect(over.snapshot()).toEqual(stuck);
  });

  test('nao tem limite por partida e nao gasta o gerador', () => {
    const a = wetGame();
    const b = wetGame();
    expect(a.shower(3, 2)).not.toBeNull();
    expect(a.shower(6, 6)).not.toBeNull();
    expect(occupancy(a.board)).toBe(0);
    expect(a.snapshot().rngState).toBe(b.snapshot().rngState);
  });

  test('a chuveirada fica na partida salva e a partida segue igual depois de recarregar', () => {
    const g = wetGame();
    g.shower(3, 2);
    const resumed = reload(g);
    expect(resumed.snapshot()).toEqual(g.snapshot());
    expect(resumed.board).toEqual(g.board);
    const rngA = createRng(8);
    const rngB = createRng(8);
    for (let i = 0; i < 15; i++) {
      playAnyLegalMove(g, rngA);
      playAnyLegalMove(resumed, rngB);
    }
    expect(resumed.snapshot()).toEqual(g.snapshot());
  });

  test('em partidas corridas, a chuveirada nunca acaba a partida nem mexe em pontos e combo', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const g = new Game(seed);
      const rng = createRng(seed + 300);
      for (let i = 0; i < 300 && !g.over; i++) {
        playAnyLegalMove(g, rng);
        if (g.over || i % 6 !== 0) continue;
        const col = Math.floor(rng() * SIZE);
        const row = Math.floor(rng() * SIZE);
        const filled = () => g.board.flat().filter((c) => c !== null).length;
        const before = { score: g.score, combo: g.combo, dry: g.dry, filled: filled() };
        const can = g.canShower(col, row);
        const result = g.shower(col, row);
        expect(result !== null, `semente ${seed}, jogada ${i}`).toBe(can);
        expect([g.score, g.combo, g.dry, g.over]).toEqual([before.score, before.combo, before.dry, false]);
        expect(filled()).toBe(before.filled - (result?.cleared.length ?? 0));
        if (result) expect(result.cleared.length).toBeGreaterThan(0);
      }
    }
  });
});
