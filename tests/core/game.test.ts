import { describe, expect, test } from 'vitest';
import { SIZE, canPlace, createBoard, occupancy, place, type Board } from '../../src/core/board';
import { Game, replay, type GameSnapshot, type Move } from '../../src/core/game';
import { shapeById } from '../../src/core/pieces';
import { createRng } from '../../src/core/rng';
import type { Piece } from '../../src/core/spawner';

const one = shapeById('um');
const piece = (id: string, tone = 0, oranges?: boolean[]): Piece => {
  const shape = shapeById(id);
  return { shape, tone, oranges: oranges ?? Array<boolean>(shape.size).fill(false), visuals: Array<number | null>(shape.size).fill(null), friends: Array<number | null>(shape.size).fill(null) };
};

function rowWithGap(board: Board, row: number, gapCol: number, orangeCol = -1): Board {
  let b = board;
  for (let c = 0; c < SIZE; c++) if (c !== gapCol) b = place(b, one, c, row, 1, [c === orangeCol]);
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

/** Joga a primeira jogada valida que encontrar; devolve falso se nao houver. */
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

describe('partida nova', () => {
  test('comeca com tabuleiro vazio, 3 pecas, 0 pontos e em andamento', () => {
    const g = new Game(10);
    expect(occupancy(g.board)).toBe(0);
    expect(g.tray.filter(Boolean)).toHaveLength(3);
    expect(g.score).toBe(0);
    expect(g.oranges).toBe(0);
    expect(g.over).toBe(false);
  });

  test('a mesma semente da a mesma primeira bandeja', () => {
    expect(new Game(77).tray).toEqual(new Game(77).tray);
  });
});

describe('jogada invalida', () => {
  test('fora do tabuleiro devolve null e nao muda nada', () => {
    const g = Game.restore(snapshot({ tray: [piece('linha5-h'), piece('um'), piece('um')] }));
    expect(g.play(0, 6, 0)).toBeNull();
    expect(g.score).toBe(0);
    expect(g.tray[0]).not.toBeNull();
    expect(g.moves).toHaveLength(0);
    expect(occupancy(g.board)).toBe(0);
  });

  test('sobre celula ocupada devolve null', () => {
    const g = Game.restore(snapshot({ board: place(createBoard(), one, 3, 3, 0, [false]) }));
    expect(g.play(0, 3, 3)).toBeNull();
  });

  test('posicao da bandeja ja usada ou inexistente devolve null', () => {
    const g = Game.restore(snapshot({ tray: [null, piece('um'), piece('um')] }));
    expect(g.play(0, 0, 0)).toBeNull();
    expect(g.play(5, 0, 0)).toBeNull();
  });
});

describe('jogada valida', () => {
  test('encaixa a peca com seu tom, tira da bandeja e soma 10 por capivara', () => {
    const g = Game.restore(snapshot({ tray: [piece('linha3-h', 2), piece('um'), piece('um')] }));
    const result = g.play(0, 1, 4);
    expect(result?.scoreGained).toBe(30);
    expect(g.score).toBe(30);
    expect(g.tray[0]).toBeNull();
    expect(g.board[4][1]).toEqual({ tone: 2, orange: false, visual: null, friend: null });
    expect(g.board[4][3]).toEqual({ tone: 2, orange: false, visual: null, friend: null });
    expect(g.moves).toEqual([{ tray: 0, col: 1, row: 4 }]);
  });

  test('a bandeja nova so chega depois da terceira peca', () => {
    const g = Game.restore(snapshot({}));
    g.play(0, 0, 0);
    g.play(1, 2, 0);
    expect(g.tray.filter(Boolean)).toHaveLength(1);
    expect(g.trayNumber).toBe(1);
    const third = g.play(2, 4, 0);
    expect(third?.newTray).toBe(true);
    expect(g.tray.filter(Boolean)).toHaveLength(3);
    expect(g.trayNumber).toBe(2);
  });
});

describe('limpeza', () => {
  test('fechar uma fileira limpa as 8 celulas e vale 10 + 100', () => {
    const board = place(rowWithGap(createBoard(), 0, 7), one, 4, 5, 0, [false]);
    const g = Game.restore(snapshot({ board }));
    const result = g.play(0, 7, 0);
    expect(result?.cleared).toHaveLength(8);
    expect(result?.lines).toEqual({ rows: [0], cols: [] });
    expect(result?.scoreGained).toBe(110);
    expect(g.board[0].every((c) => c === null)).toBe(true);
    expect(g.board[5][4]).not.toBeNull();
    expect(g.combo).toBe(1);
  });

  test('cada laranja limpa rende 1 laranjinha, inclusive a da peca recem-encaixada', () => {
    const board = place(rowWithGap(createBoard(), 0, 7, 2), one, 4, 5, 0, [true]);
    const g = Game.restore(snapshot({ board, tray: [piece('um', 0, [true]), piece('um'), piece('um')] }));
    const result = g.play(0, 7, 0);
    expect(result?.orangesGained).toBe(2);
    expect(g.oranges).toBe(2);
  });

  test('laranja que continua no tabuleiro nao rende nada', () => {
    const g = Game.restore(snapshot({ tray: [piece('um', 0, [true]), piece('um'), piece('um')] }));
    g.play(0, 0, 0);
    expect(g.oranges).toBe(0);
  });

  test('esvaziar o tabuleiro inteiro rende mais 1000', () => {
    const g = Game.restore(snapshot({ board: rowWithGap(createBoard(), 0, 7) }));
    const result = g.play(0, 7, 0);
    expect(result?.emptyBoardBonus).toBe(true);
    expect(result?.scoreGained).toBe(10 + 100 + 1000);
  });

  test('a segunda limpeza seguida vale 1,5 vezes', () => {
    let board = rowWithGap(createBoard(), 0, 7);
    board = rowWithGap(board, 1, 7);
    board = place(board, one, 4, 5, 0, [false]);
    const g = Game.restore(snapshot({ board }));
    expect(g.play(0, 7, 0)?.scoreGained).toBe(110);
    expect(g.play(1, 7, 1)?.scoreGained).toBe(10 + 150);
    expect(g.combo).toBe(2);
  });

  test('o combo zera depois de 3 jogadas seguidas sem limpar', () => {
    const g = Game.restore(snapshot({ combo: 2, dry: 0 }));
    g.play(0, 0, 0);
    g.play(1, 2, 2);
    expect(g.combo).toBe(2);
    g.play(2, 4, 4);
    expect(g.combo).toBe(0);
  });
});

describe('fim de partida', () => {
  /** Xadrez: so cabem pecas de 1 celula. */
  function checkerboard(): Board {
    let b = createBoard();
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if ((r + c) % 2 === 0) b = place(b, one, c, r, 0, [false]);
    return b;
  }

  test('acaba no meio da bandeja quando a peca que sobrou nao cabe', () => {
    const g = Game.restore(snapshot({ board: checkerboard(), tray: [piece('um'), piece('quadrado3'), null] }));
    const result = g.play(0, 1, 0);
    expect(result?.over).toBe(true);
    expect(g.over).toBe(true);
  });

  test('nao acaba enquanto alguma peca da bandeja cabe', () => {
    const g = Game.restore(snapshot({ board: checkerboard(), tray: [piece('um'), piece('um'), null] }));
    expect(g.play(0, 1, 0)?.over).toBe(false);
  });

  test('partida encerrada nao aceita mais jogadas', () => {
    const g = Game.restore(snapshot({ over: true }));
    expect(g.play(0, 0, 0)).toBeNull();
  });
});

describe('salvar, retomar e reexecutar', () => {
  test('retomar um snapshot e continuar da no mesmo que nao ter parado', () => {
    const a = new Game(5);
    const b = new Game(5);
    const rngA = createRng(9);
    const rngB = createRng(9);
    for (let i = 0; i < 7; i++) {
      playAnyLegalMove(a, rngA);
      playAnyLegalMove(b, rngB);
    }
    const resumed = Game.restore(JSON.parse(JSON.stringify(a.snapshot())));
    for (let i = 0; i < 12; i++) {
      playAnyLegalMove(resumed, rngA);
      playAnyLegalMove(b, rngB);
    }
    expect(resumed.snapshot()).toEqual(b.snapshot());
  });

  test('reexecutar a semente com as mesmas jogadas reproduz pontos, laranjas e tabuleiro', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const g = new Game(seed);
      const rng = createRng(seed + 1000);
      for (let i = 0; i < 60 && !g.over; i++) playAnyLegalMove(g, rng);
      const again = replay(seed, g.moves);
      expect(again.score, `semente ${seed}`).toBe(g.score);
      expect(again.oranges).toBe(g.oranges);
      expect(again.board).toEqual(g.board);
      expect(again.over).toBe(g.over);
    }
  });

  test('o visual da peca vai para o tabuleiro, para o resultado da jogada e volta do snapshot', () => {
    const dressed: Piece = { ...piece('linha3-h', 2), visuals: [1, null, 0] };
    const g = Game.restore(snapshot({ board: rowWithGap(createBoard(), 0, 7), tray: [dressed, { ...piece('um'), visuals: [2] }, piece('um')] }));
    const first = g.play(0, 1, 4)!;
    expect(first.placed.map((c) => c.visual)).toEqual([1, null, 0]);
    expect(g.board[4].slice(1, 4).map((c) => c?.visual)).toEqual([1, null, 0]);

    const resumed = Game.restore(JSON.parse(JSON.stringify(g.snapshot())));
    expect(resumed.board[4].slice(1, 4).map((c) => c?.visual)).toEqual([1, null, 0]);
    expect(resumed.tray[1]?.visuals).toEqual([2]);
    // a capivara que fecha a fileira sai dela com o visual que tinha
    const second = resumed.play(1, 7, 0)!;
    expect(second.cleared.find((c) => c.col === 7)?.visual).toBe(2);
  });

  test('partida salva antes de existirem os visuais abre sem erro e sem acessorio', () => {
    const old = JSON.parse(JSON.stringify(snapshot({ board: rowWithGap(createBoard(), 3, 7, 2), tray: [piece('linha3-h'), null, piece('um')] })));
    for (const row of old.board) for (const cell of row) if (cell) delete cell.visual;
    for (const p of old.tray) {
      if (!p) continue;
      delete p.visuals;
      // da forma salva so o `id` conta
      p.shape = { id: p.shape.id };
    }
    const g = Game.restore(old);
    expect(g.board[3][2]).toEqual({ tone: 1, orange: true, visual: null, friend: null });
    expect(g.tray[0]?.visuals).toEqual([null, null, null]);
    const result = g.play(2, 7, 3)!;
    expect(result.cleared).toHaveLength(SIZE);
    expect(result.cleared.every((c) => c.visual === null)).toBe(true);
  });

  test('reexecucao recusa uma lista com jogada invalida', () => {
    expect(() => replay(3, [{ tray: 0, col: 99, row: 0 }])).toThrow();
  });
});
