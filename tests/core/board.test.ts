import { describe, expect, test } from 'vitest';
import { shapeById } from '../../src/core/pieces';
import { SIZE, canPlace, clearLines, createBoard, fitsAnywhere, fullLines, occupancy, place } from '../../src/core/board';

const one = shapeById('um');
const line5h = shapeById('linha5-h');
const line3h = shapeById('linha3-h');
const sq3 = shapeById('quadrado3');
const noOranges = (n: number) => Array<boolean>(n).fill(false);

function fillRow(board: ReturnType<typeof createBoard>, row: number, except: number[] = []) {
  let b = board;
  for (let c = 0; c < SIZE; c++) if (!except.includes(c)) b = place(b, one, c, row, 0, [false]);
  return b;
}
function fillCol(board: ReturnType<typeof createBoard>, col: number, except: number[] = []) {
  let b = board;
  for (let r = 0; r < SIZE; r++) if (!except.includes(r) && b[r][col] === null) b = place(b, one, col, r, 0, [false]);
  return b;
}

describe('tabuleiro', () => {
  test('nasce 8x8 e vazio', () => {
    const b = createBoard();
    expect(SIZE).toBe(8);
    expect(b).toHaveLength(8);
    expect(b.every((row) => row.length === 8 && row.every((c) => c === null))).toBe(true);
  });

  test('peca cabe em lugar vazio dentro da grade', () => {
    expect(canPlace(createBoard(), line5h, 3, 0)).toBe(true);
  });

  test('peca nao cabe se passa da borda direita', () => {
    expect(canPlace(createBoard(), line5h, 4, 0)).toBe(false);
  });

  test('peca nao cabe em posicao negativa nem abaixo da grade', () => {
    expect(canPlace(createBoard(), one, -1, 0)).toBe(false);
    expect(canPlace(createBoard(), sq3, 0, 6)).toBe(false);
  });

  test('peca nao cabe sobre celula ocupada', () => {
    const b = place(createBoard(), one, 4, 0, 0, [false]);
    expect(canPlace(b, line5h, 0, 0)).toBe(false);
  });

  test('place grava tom e laranja em cada celula e nao altera o tabuleiro original', () => {
    const original = createBoard();
    const b = place(original, line3h, 2, 5, 3, [false, true, false]);
    expect(b[5][2]).toEqual({ tone: 3, orange: false, visual: null, friend: null });
    expect(b[5][3]).toEqual({ tone: 3, orange: true, visual: null, friend: null });
    expect(b[5][4]).toEqual({ tone: 3, orange: false, visual: null, friend: null });
    expect(original[5][2]).toBeNull();
  });

  test('place recusa encaixe invalido', () => {
    expect(() => place(createBoard(), line5h, 6, 0, 0, noOranges(5))).toThrow();
  });

  test('fullLines acha fileira e coluna cheias', () => {
    let b = fillRow(createBoard(), 2);
    b = fillCol(b, 6);
    expect(fullLines(b)).toEqual({ rows: [2], cols: [6] });
  });

  test('fileira com um buraco nao esta cheia', () => {
    expect(fullLines(fillRow(createBoard(), 2, [5]))).toEqual({ rows: [], cols: [] });
  });

  test('clearLines esvazia as fileiras e conta o cruzamento uma vez so', () => {
    let b = fillRow(createBoard(), 2);
    b = fillCol(b, 6);
    const { board, cleared } = clearLines(b, fullLines(b));
    expect(cleared).toHaveLength(15); // 8 + 8 - 1 do cruzamento
    expect(occupancy(board)).toBe(0);
  });

  test('clearLines informa quais celulas tinham laranja', () => {
    let b = place(createBoard(), line3h, 0, 0, 1, [false, true, false]);
    b = place(b, line5h, 3, 0, 1, noOranges(5));
    const { cleared } = clearLines(b, fullLines(b));
    expect(cleared.filter((c) => c.orange)).toEqual([{ col: 1, row: 0, orange: true, tone: 1, visual: null, friend: null }]);
  });

  test('place grava o visual de cada capivara e clearLines devolve o visual de quem saiu', () => {
    let b = place(createBoard(), line3h, 0, 0, 1, noOranges(3), [2, null, 0]);
    expect(b[0].slice(0, 3).map((c) => c?.visual)).toEqual([2, null, 0]);
    b = place(b, line5h, 3, 0, 1, noOranges(5));
    const { cleared } = clearLines(b, fullLines(b));
    expect(cleared.map((c) => c.visual)).toEqual([2, null, 0, null, null, null, null, null]);
  });

  test('clearLines nao mexe em celulas fora das fileiras limpas', () => {
    let b = fillRow(createBoard(), 0);
    b = place(b, one, 3, 4, 2, [true]);
    const { board } = clearLines(b, fullLines(b));
    expect(board[4][3]).toEqual({ tone: 2, orange: true, visual: null, friend: null });
  });

  test('occupancy e a fracao de celulas ocupadas', () => {
    expect(occupancy(fillRow(fillRow(createBoard(), 0), 1))).toBe(16 / 64);
  });

  test('fitsAnywhere e falso quando nao sobra espaco para a forma', () => {
    // deixa so celulas isoladas livres: o 3x3 nao cabe, o 1x1 cabe
    let b = createBoard();
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if ((r + c) % 2 === 0) b = place(b, one, c, r, 0, [false]);
    expect(fitsAnywhere(b, sq3)).toBe(false);
    expect(fitsAnywhere(b, one)).toBe(true);
  });
});
