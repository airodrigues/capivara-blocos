import { describe, expect, test } from 'vitest';
import { SIZE, createBoard, place } from '../../src/core/board';
import { Game } from '../../src/core/game';
import { shapeById } from '../../src/core/pieces';
import { createRng } from '../../src/core/rng';
import { aleatorio, guloso, meioTermo, type Robo } from '../../src/robo/robos';
import { jogarPartida, resumir, rodar, type Partida } from '../../src/robo/rodada';

const one = shapeById('um');

describe('robos', () => {
  test('o aleatorio so faz jogada valida e a partida acaba', () => {
    for (const p of rodar(50, aleatorio)) {
      expect(p.game.over).toBe(true);
      expect(p.bateuTeto).toBe(false);
      expect(p.jogadas).toBe(p.game.moves.length);
      expect(p.pontos).toBe(p.game.score);
      expect(p.laranjas).toBe(p.game.oranges);
    }
  });

  test('o guloso fecha a fileira quando pode', () => {
    const game = new Game(1);
    let board = createBoard();
    for (let c = 0; c < SIZE; c++) if (c !== 5) board = place(board, one, c, 0, 0, [false]);
    game.board = board;
    game.tray = [null, { shape: one, tone: 0, oranges: [false], visuals: [null], friends: [null] }, null];
    expect(guloso(game, createRng(3))).toEqual({ tray: 1, col: 5, row: 0 });
  });

  test('sem jogada valida o robo devolve null', () => {
    const game = new Game(1);
    game.tray = [null, null, null];
    expect(aleatorio(game, createRng(1))).toBeNull();
    expect(guloso(game, createRng(1))).toBeNull();
  });

  test('mesma semente, mesma partida, nos tres robos', () => {
    for (const robo of [aleatorio, guloso, meioTermo(0.3)]) {
      expect(jogarPartida(77, robo).game.moves).toEqual(jogarPartida(77, robo).game.moves);
    }
  });

  test('meioTermo(0) joga como o guloso e meioTermo(1) como o aleatorio', () => {
    expect(jogarPartida(5, meioTermo(0)).game.moves).toEqual(jogarPartida(5, guloso).game.moves);
    expect(jogarPartida(5, meioTermo(1)).game.moves).toEqual(jogarPartida(5, aleatorio).game.moves);
  });

  test('sementeDoRobo muda o jeito de jogar sem mudar as pecas', () => {
    const a = jogarPartida(21, guloso, { mode: 'banho' });
    const b = jogarPartida(21, guloso, { mode: 'banho', sementeDoRobo: 99 });
    expect(b.game.moves).not.toEqual(a.game.moves);
    expect(b.game.seed).toBe(a.game.seed);
  });

  test('o teto encerra a partida e fica marcado', () => {
    const p = jogarPartida(9, guloso, { teto: 5 });
    expect(p.bateuTeto).toBe(true);
    expect(p.jogadas).toBe(5);
  });

  test('os amigos coletados vem das capivaras limpas', () => {
    const todos = rodar(30, guloso).flatMap((p) => p.amigos);
    expect(todos.length).toBeGreaterThan(0);
    for (const a of todos) expect(Number.isInteger(a)).toBe(true);
  });

  test('aoJogar recebe cada jogada', () => {
    const vistos: number[] = [];
    const p = jogarPartida(11, guloso, { aoJogar: (r) => vistos.push(r.scoreGained) });
    expect(vistos.length).toBe(p.jogadas);
    expect(vistos.reduce((a, b) => a + b, 0)).toBe(p.pontos);
  });
});

describe('resumo', () => {
  const feita = (jogadas: number, extra: Partial<Partida> = {}): Partida =>
    ({ jogadas, pontos: jogadas * 100, laranjas: jogadas / 10, amigos: [], bateuTeto: false, game: null as unknown as Game, ...extra }) as Partida;

  test('percentis, curtas, minutos e medias', () => {
    const r = resumir([feita(10), feita(20, { amigos: [1, 2] }), feita(40), feita(80, { bateuTeto: true })], 3);
    expect(r.partidas).toBe(4);
    expect(r.jogadas).toEqual({ p10: 10, p50: 20, p90: 40 });
    expect(r.minutos.p50).toBe(1);
    expect(r.curtas).toBe(0.5);
    expect(r.noTeto).toBe(1);
    expect(r.laranjas).toBeCloseTo(3.75);
    expect(r.amigos).toBe(0.5);
    expect(r.pontos.p50).toBe(2000);
  });

  test('a mesma rodada da o mesmo resumo', () => {
    const robo: Robo = meioTermo(0.2);
    expect(resumir(rodar(20, robo), 3)).toEqual(resumir(rodar(20, robo), 3));
  });
});
