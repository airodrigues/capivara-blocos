import { describe, expect, test } from 'vitest';
import { banhoSeed, type BanhoResult } from '../../src/ui/banho';
import { fetchRank, isPlayerId, newPlayerId, sendBanho } from '../../src/ui/placar';

const result: BanhoResult = { day: '2026-11-23', seed: banhoSeed('2026-11-23'), score: 3490, moves: [{ tray: 0, col: 1, row: 2 }] };
const PLAYER = '0123456789abcdef0123456789abcdef';

/** Um `fetch` de mentira: guarda o pedido e responde o que o teste mandar. */
function fake(respond: () => Promise<Response>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetcher = (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return respond();
  };
  return { calls, fetcher };
}
const reply = (status: number, body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('o codigo do jogador', () => {
  test('32 letras de 0 a f, no formato que o servidor aceita', () => {
    const id = newPlayerId();
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(isPlayerId(id)).toBe(true);
    expect(newPlayerId()).not.toBe(id);
  });

  test('o uuid do navegador tambem vale; texto curto ou estranho, nao', () => {
    expect(isPlayerId('3b241101-e2bb-4255-8caf-4136c566a962')).toBe(true);
    expect(isPlayerId('curto')).toBe(false);
    expect(isPlayerId('com espaco 0123456789abcdef')).toBe(false);
    expect(isPlayerId(null)).toBe(false);
  });
});

describe('enviar o Banho', () => {
  test('manda jogador, dia, semente, pontos e jogadas para /daily/score', async () => {
    const { calls, fetcher } = fake(reply(200, { day: result.day, score: 3490, band: 72, players: 40 }));
    expect(await sendBanho('http://localhost:8787/', PLAYER, result, fetcher)).toEqual({ kind: 'ok', band: 72, players: 40 });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('http://localhost:8787/daily/score');
    expect(calls[0].init?.method).toBe('POST');
    expect(JSON.parse(calls[0].init?.body as string)).toEqual({ player: PLAYER, ...result });
  });

  test('sem faixa ainda (poucos jogadores): ok, com faixa null', async () => {
    const { fetcher } = fake(reply(200, { day: result.day, score: 3490, band: null, players: 2 }));
    expect(await sendBanho('http://s', PLAYER, result, fetcher)).toEqual({ kind: 'ok', band: null, players: 2 });
  });

  test('faixa fora de 1 a 99 vira null', async () => {
    const { fetcher } = fake(reply(200, { band: 100, players: 9 }));
    expect(await sendBanho('http://s', PLAYER, result, fetcher)).toEqual({ kind: 'ok', band: null, players: 9 });
  });

  test('recusa de vez so quando o proprio servidor diz que nunca aceita (dia que passou, partida, envio estragado)', async () => {
    for (const [status, error] of [[422, 'dia'], [422, 'partida'], [400, 'formato'], [400, 'jogador'], [413, 'tamanho']] as const) {
      const { fetcher } = fake(reply(status, { error }));
      expect(await sendBanho('http://s', PLAYER, result, fetcher), `${status} ${error}`).toEqual({ kind: 'refused', error });
    }
  });

  test('Banho de um dia a frente de Brasilia ("cedo"): tenta de novo depois', async () => {
    expect(await sendBanho('http://s', PLAYER, result, fake(reply(422, { error: 'cedo' })).fetcher)).toEqual({ kind: 'offline' });
  });

  test('4xx de outro lugar no caminho (rota mal ligada, bloqueio, limite de envios) nao apaga o pendente', async () => {
    for (const status of [403, 404, 405, 429]) {
      expect(await sendBanho('http://s', PLAYER, result, fake(() => Promise.resolve(new Response('<html>erro</html>', { status }))).fetcher), String(status)).toEqual({ kind: 'offline' });
      expect(await sendBanho('http://s', PLAYER, result, fake(reply(status, { error: 'outra coisa' })).fetcher), String(status)).toEqual({ kind: 'offline' });
    }
  });

  test('5xx (o D1 no limite), erro de rede ou resposta estragada e "sem rede"', async () => {
    expect(await sendBanho('http://s', PLAYER, result, fake(reply(503, { error: 'placar' })).fetcher)).toEqual({ kind: 'offline' });
    expect(await sendBanho('http://s', PLAYER, result, fake(() => Promise.reject(new TypeError('Failed to fetch'))).fetcher)).toEqual({ kind: 'offline' });
    expect(await sendBanho('http://s', PLAYER, result, fake(() => Promise.resolve(new Response('<html>', { status: 200 }))).fetcher)).toEqual({ kind: 'offline' });
  });

  test('o pedido leva um sinal para desistir se demorar', async () => {
    const { calls, fetcher } = fake(reply(200, { band: 10, players: 9 }));
    await sendBanho('http://s', PLAYER, result, fetcher);
    expect(calls[0].init?.signal).toBeInstanceOf(AbortSignal);
  });
});

describe('perguntar a faixa', () => {
  test('GET /daily/rank com o dia e o jogador', async () => {
    const { calls, fetcher } = fake(reply(200, { day: result.day, score: 3490, band: 80, players: 60 }));
    expect(await fetchRank('http://s', PLAYER, '2026-11-23', fetcher)).toEqual({ kind: 'ok', band: 80, players: 60 });
    expect(calls[0].url).toBe(`http://s/daily/rank?day=2026-11-23&player=${PLAYER}`);
    expect(calls[0].init?.method).toBe('GET');
  });

  test('o servidor nao tem o Banho desse jogador: recusa (e o jogo manda de novo)', async () => {
    expect(await fetchRank('http://s', PLAYER, '2026-11-23', fake(reply(404, { error: 'sem-placar' })).fetcher)).toEqual({ kind: 'refused', error: 'sem-placar' });
  });

  test('404 que nao e do servidor (pagina de erro do dominio): sem rede, a faixa guardada fica', async () => {
    expect(await fetchRank('http://s', PLAYER, '2026-11-23', fake(() => Promise.resolve(new Response('Not found', { status: 404 }))).fetcher)).toEqual({ kind: 'offline' });
    expect(await fetchRank('http://s', PLAYER, '2026-11-23', fake(reply(404, { error: 'rota' })).fetcher)).toEqual({ kind: 'offline' });
  });
});
