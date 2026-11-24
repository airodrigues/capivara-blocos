import { describe, expect, test } from 'vitest';
import { SIZE } from '../../src/core/board';
import { Game, replay } from '../../src/core/game';
import { banhoSeed, type BanhoResult } from '../../src/ui/banho';
import { MAX_BODY, MAX_MOVES, MIN_PLAYERS, acceptedDays, band, brasiliaDay, handle, type Placar } from '../../servidor/src/regra';

/** Joga o Banho de um dia ate o fim; `pick` escolhe entre as jogadas que cabem (a primeira, por padrao). */
function playToEnd(day: string, pick = 0): BanhoResult {
  const game = new Game(banhoSeed(day), 'banho');
  while (!game.over) {
    const options: [number, number, number][] = [];
    for (let tray = 0; tray < 3; tray++) {
      const piece = game.tray[tray];
      if (!piece) continue;
      for (let row = 0; row < SIZE; row++) for (let col = 0; col < SIZE; col++) options.push([tray, col, row]);
    }
    let played = false;
    for (let i = 0; i < options.length && !played; i++) {
      const [tray, col, row] = options[(i + pick * 7) % options.length];
      played = game.play(tray, col, row) !== null;
    }
    if (!played) throw new Error('o robo nao achou jogada numa partida que nao acabou');
  }
  return { day, seed: game.seed, score: game.score, moves: game.moves.map((m) => ({ ...m })) };
}

/** O placar em memoria, com o mesmo contrato do D1: o primeiro envio do jogador no dia vale. */
class MemoryPlacar implements Placar {
  rows = new Map<string, { day: string; player: string; score: number; moves: string; at: string }>();
  failing = false;
  async save(entry: { day: string; player: string; score: number; moves: string; at: string }): Promise<number> {
    if (this.failing) throw new Error('D1: limite do dia');
    const key = `${entry.day}|${entry.player}`;
    if (!this.rows.has(key)) this.rows.set(key, entry);
    return this.rows.get(key)!.score;
  }
  async find(day: string, player: string): Promise<number | null> {
    if (this.failing) throw new Error('D1: limite do dia');
    return this.rows.get(`${day}|${player}`)?.score ?? null;
  }
  async count(day: string, score: number): Promise<{ total: number; lower: number }> {
    const ofDay = [...this.rows.values()].filter((r) => r.day === day);
    return { total: ofDay.length, lower: ofDay.filter((r) => r.score < score).length };
  }
}

const DAY = '2026-11-23';
/** 23/11 ao meio-dia em Brasilia. */
const NOON = new Date('2026-11-23T15:00:00Z');
const finished = playToEnd(DAY);
const player = (n: number) => `jogador-${String(n).padStart(10, '0')}`;

const post = (body: unknown, now = NOON, placar: Placar = new MemoryPlacar()) =>
  handle(new Request('http://x/daily/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) }), placar, now);
const rank = (placar: Placar, day: string, who: string) => handle(new Request(`http://x/daily/rank?day=${day}&player=${who}`), placar, NOON);

describe('o dia do servidor (Brasilia)', () => {
  test('o dia em Brasilia e o de UTC menos 3 horas', () => {
    expect(brasiliaDay(new Date('2026-11-23T02:59:00Z'))).toBe('2026-11-22');
    expect(brasiliaDay(new Date('2026-11-23T03:00:00Z'))).toBe('2026-11-23');
    expect(brasiliaDay(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12-31');
  });

  test('aceita hoje e ontem, nada alem', () => {
    expect(acceptedDays(NOON)).toEqual(['2026-11-23', '2026-11-22']);
    expect(acceptedDays(new Date('2026-12-01T12:00:00Z'))).toEqual(['2026-12-01', '2026-11-30']);
  });
});

describe('a faixa', () => {
  test('a parte dos outros que fez menos pontos, para baixo', () => {
    expect(band(72, 101)).toBe(72);
    expect(band(2, 5)).toBe(50);
    expect(band(4, 7)).toBe(66);
  });

  test('so a partir de 5 jogadores no dia', () => {
    expect(MIN_PLAYERS).toBe(5);
    expect(band(3, 4)).toBeNull();
    expect(band(3, 5)).toBe(75);
  });

  test('0% nao aparece, e o primeiro de todos fica em 99%', () => {
    expect(band(0, 50)).toBeNull();
    expect(band(49, 50)).toBe(99);
  });
});

describe('POST /daily/score', () => {
  test('confere com replay, grava os pontos e devolve a faixa', async () => {
    const placar = new MemoryPlacar();
    const res = await post({ player: player(1), ...finished }, NOON, placar);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ day: DAY, score: finished.score, band: null, players: 1 });
    const row = placar.rows.get(`${DAY}|${player(1)}`)!;
    expect(row.score).toBe(replay(finished.seed, finished.moves, 'banho').score);
    expect(JSON.parse(row.moves)).toEqual(finished.moves);
    expect(row.at).toBe(NOON.toISOString());
  });

  test('o primeiro envio do dia vale; o reenvio devolve o que ficou', async () => {
    const placar = new MemoryPlacar();
    await post({ player: player(1), ...finished }, NOON, placar);
    const other = playToEnd(DAY, 3);
    expect(other.score).not.toBe(finished.score);
    const res = await post({ player: player(1), ...other }, NOON, placar);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { score: number }).score).toBe(finished.score);
    expect(placar.rows.size).toBe(1);
  });

  test('com 5 jogadores, cada um recebe a sua faixa (empate nao conta a favor)', async () => {
    const placar = new MemoryPlacar();
    for (let i = 0; i < 4; i++) placar.rows.set(`${DAY}|${player(10 + i)}`, { day: DAY, player: player(10 + i), score: [0, 10, finished.score, 1e9][i], moves: '[]', at: '' });
    const res = await post({ player: player(1), ...finished }, NOON, placar);
    // dos 4 outros, 2 fizeram menos (o empate nao entra): 50%
    expect(await res.json()).toEqual({ day: DAY, score: finished.score, band: 50, players: 5 });
  });

  test('so conta os jogadores do mesmo dia', async () => {
    const placar = new MemoryPlacar();
    for (let i = 0; i < 9; i++) placar.rows.set(`2026-11-22|${player(10 + i)}`, { day: '2026-11-22', player: player(10 + i), score: 0, moves: '[]', at: '' });
    const res = await post({ player: player(1), ...finished }, NOON, placar);
    expect(((await res.json()) as { players: number }).players).toBe(1);
  });

  test('o Banho de ontem ainda vale; o de anteontem e o de amanha, nao', async () => {
    const yesterday = playToEnd('2026-11-22');
    expect((await post({ player: player(1), ...yesterday })).status).toBe(200);
    const before = playToEnd('2026-11-21');
    const res = await post({ player: player(1), ...before });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: 'dia' });
    // amanha em Brasilia: "cedo", e o jogo tenta de novo depois (no dia seguinte ele passa)
    const tomorrow = playToEnd('2026-11-24');
    const early = await post({ player: player(1), ...tomorrow });
    expect(early.status).toBe(422);
    expect(await early.json()).toEqual({ error: 'cedo' });
    expect((await post({ player: player(1), ...tomorrow }, new Date('2026-11-24T15:00:00Z'))).status).toBe(200);
  });

  test('passou da meia-noite em Brasilia: o de ontem vale, o de hoje ainda nao existia', async () => {
    const justAfter = new Date('2026-11-24T03:10:00Z');
    expect((await post({ player: player(1), ...finished }, justAfter)).status).toBe(200);
  });

  test('pontos que nao conferem, jogada impossivel, partida que nao acabou e semente de outro dia sao recusados', async () => {
    const cases: BanhoResult[] = [
      { ...finished, score: finished.score + 10 },
      { ...finished, moves: [{ tray: 0, col: 7, row: 7 }, { tray: 0, col: 7, row: 7 }, ...finished.moves.slice(2)] },
      { ...finished, moves: finished.moves.slice(0, 2), score: replay(finished.seed, finished.moves.slice(0, 2), 'banho').score },
      { ...finished, seed: banhoSeed('2026-11-24') },
    ];
    for (const result of cases) {
      const placar = new MemoryPlacar();
      const res = await post({ player: player(1), ...result }, NOON, placar);
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({ error: 'partida' });
      expect(placar.rows.size).toBe(0);
    }
  });

  test('envio fora do formato da 400', async () => {
    expect((await post('nao e json')).status).toBe(400);
    expect((await post({ ...finished })).status).toBe(400);
    expect((await post({ player: 'curto', ...finished })).status).toBe(400);
    expect((await post({ player: player(1), ...finished, day: '2026-02-30' })).status).toBe(400);
    expect((await post({ player: player(1), ...finished, moves: [{ tray: 3, col: 0, row: 0 }] })).status).toBe(400);
    expect((await post({ player: player(1), ...finished, score: -1 })).status).toBe(400);
  });

  test('jogadas demais ou corpo grande demais da 413, sem refazer a partida', async () => {
    const many = Array.from({ length: MAX_MOVES + 1 }, () => ({ tray: 0, col: 0, row: 0 }));
    expect((await post({ player: player(1), ...finished, moves: many })).status).toBe(413);
    expect((await post(`{"player":"${player(1)}","pad":"${'x'.repeat(MAX_BODY)}"}`)).status).toBe(413);
  });

  test('falha do placar (limite do D1) da 503', async () => {
    const placar = new MemoryPlacar();
    placar.failing = true;
    const res = await post({ player: player(1), ...finished }, NOON, placar);
    expect(res.status).toBe(503);
  });

  test('responde com CORS, e o OPTIONS do navegador passa', async () => {
    const res = await post({ player: player(1), ...finished });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    const pre = await handle(new Request('http://x/daily/score', { method: 'OPTIONS' }), new MemoryPlacar(), NOON);
    expect(pre.status).toBe(204);
    expect(pre.headers.get('Access-Control-Allow-Headers')).toContain('Content-Type');
  });
});

describe('GET /daily/rank', () => {
  test('a faixa de agora: sobe quando chegam jogadores com menos pontos', async () => {
    const placar = new MemoryPlacar();
    await post({ player: player(1), ...finished }, NOON, placar);
    expect(await (await rank(placar, DAY, player(1))).json()).toEqual({ day: DAY, score: finished.score, band: null, players: 1 });
    for (let i = 0; i < 9; i++) placar.rows.set(`${DAY}|${player(20 + i)}`, { day: DAY, player: player(20 + i), score: i < 6 ? 0 : 1e9, moves: '[]', at: '' });
    expect(await (await rank(placar, DAY, player(1))).json()).toEqual({ day: DAY, score: finished.score, band: 66, players: 10 });
  });

  test('quem nao enviou o dia recebe 404; pedido estragado, 400', async () => {
    const placar = new MemoryPlacar();
    expect((await rank(placar, DAY, player(1))).status).toBe(404);
    expect((await rank(placar, 'ontem', player(1))).status).toBe(400);
    expect((await rank(placar, DAY, 'x')).status).toBe(400);
  });

  test('rota desconhecida da 404', async () => {
    expect((await handle(new Request('http://x/save'), new MemoryPlacar(), NOON)).status).toBe(404);
  });
});
