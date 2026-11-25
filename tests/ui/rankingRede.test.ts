import { describe, expect, test } from 'vitest';
import type { EnvioRanking, RespostaRanking, RespostaTop } from '../../src/ui/ranking';
import { buscarTop, enviarRanking } from '../../src/ui/rankingRede';

const PLAYER = '0123456789abcdef0123456789abcdef';
const ENVIO: EnvioRanking = { seed: 7, moves: [{ tray: 0, col: 1, row: 2 }], pontos: 30, nucleo: 'abc', fim: 1, tentativas: 0 };
const OK: RespostaRanking = { apelido: 'Manga Lunar', pontos: 30, semana: { periodo: 'S2026-48', posicao: 8, novoMelhor: true }, ano: { periodo: 'A2026', posicao: 20 } };
const TOP: RespostaTop = { periodo: 'A2026', zeraEm: 100, top: [], voce: null, apelido: null };

function fake(respond: () => Promise<Response>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetcher = (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return respond();
  };
  return { calls, fetcher };
}
const reply = (status: number, body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('enviarRanking', () => {
  test('manda { player, seed, moves } para /ranking/score; 200 da ok', async () => {
    const { calls, fetcher } = fake(reply(200, OK));
    expect(await enviarRanking('http://s/', PLAYER, ENVIO, fetcher)).toEqual({ kind: 'ok', resposta: OK });
    expect(calls[0].url).toBe('http://s/ranking/score');
    expect(calls[0].init?.method).toBe('POST');
    expect(JSON.parse(calls[0].init?.body as string)).toEqual({ player: PLAYER, seed: 7, moves: ENVIO.moves });
  });

  test.each([
    [400, 'formato'], [400, 'jogador'], [413, 'tamanho'], [422, 'partida'], [422, 'longa'], [422, 'repetida'],
  ])('a recusa %i %s da refused', async (status, error) => {
    const { fetcher } = fake(reply(status, { error }));
    expect(await enviarRanking('http://s', PLAYER, ENVIO, fetcher)).toEqual({ kind: 'refused', error });
  });

  test('5xx, 404 de outro lugar, 200 estragado, erro de rede e demora dao offline', async () => {
    for (const respond of [
      reply(503, { error: 'placar' }),
      reply(404, { error: 'rota' }),
      reply(422, { error: 'cedo' }),
      reply(200, { apelido: 'x' }),
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => Promise.resolve(new Response('<html>', { status: 502 })),
    ]) {
      expect(await enviarRanking('http://s', PLAYER, ENVIO, fake(respond).fetcher)).toEqual({ kind: 'offline' });
    }
  });

  test('a demora vira offline (o pedido e abortado)', async () => {
    const fetcher = (_url: string, init?: RequestInit) =>
      new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('abort'))));
    const { vi } = await import('vitest');
    vi.useFakeTimers();
    const p = enviarRanking('http://s', PLAYER, ENVIO, fetcher);
    await vi.advanceTimersByTimeAsync(10_000);
    vi.useRealTimers();
    expect(await p).toEqual({ kind: 'offline' });
  });
});

describe('buscarTop', () => {
  test('pede a aba e o jogador; 200 da ok', async () => {
    const { calls, fetcher } = fake(reply(200, TOP));
    expect(await buscarTop('http://s', 'ano', PLAYER, fetcher)).toEqual({ kind: 'ok', top: TOP });
    expect(calls[0].url).toBe(`http://s/ranking/top?periodo=ano&player=${PLAYER}`);
  });

  test('sem jogador, nao manda player; resposta ruim ou sem rede da offline', async () => {
    const { calls, fetcher } = fake(reply(200, TOP));
    await buscarTop('http://s', 'semana', null, fetcher);
    expect(calls[0].url).toBe('http://s/ranking/top?periodo=semana');
    expect(await buscarTop('http://s', 'semana', PLAYER, fake(reply(503, {})).fetcher)).toEqual({ kind: 'offline' });
    expect(await buscarTop('http://s', 'semana', PLAYER, fake(reply(200, { top: 1 })).fetcher)).toEqual({ kind: 'offline' });
    expect(await buscarTop('http://s', 'semana', PLAYER, fake(() => Promise.reject(new Error('x'))).fetcher)).toEqual({ kind: 'offline' });
  });
});
