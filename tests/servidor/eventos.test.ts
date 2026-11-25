import { describe, expect, test } from 'vitest';
import { MAX_EVENTS, MAX_EVENT_DATA, type EventRow, type Eventos } from '../../servidor/src/eventos';
import { MAX_BODY, handle, type Placar } from '../../servidor/src/regra';

/** A tabela de eventos em memoria, com o mesmo contrato do D1: (jogador, id) repetido nao entra. */
class MemoryEventos implements Eventos {
  rows = new Map<string, EventRow>();
  failing = false;
  async save(rows: EventRow[]): Promise<number> {
    if (this.failing) throw new Error('D1: limite do dia');
    let added = 0;
    for (const row of rows) {
      const key = `${row.player}|${row.id}`;
      if (this.rows.has(key)) continue;
      this.rows.set(key, row);
      added++;
    }
    return added;
  }
}

/** O placar nao entra nestes testes. */
const noPlacar: Placar = {
  save: () => Promise.reject(new Error('sem placar')),
  find: () => Promise.reject(new Error('sem placar')),
  count: () => Promise.reject(new Error('sem placar')),
};

const PLAYER = '0123456789abcdef0123456789abcdef';
/** 23/11 ao meio-dia em Brasilia. */
const NOON = new Date('2026-11-23T15:00:00Z');
const event = (n: number, extra: Record<string, unknown> = {}) => ({ id: `evento-${String(n).padStart(4, '0')}`, name: 'abertura', time: NOON.getTime(), ...extra });

const post = (body: unknown, eventos: Eventos | undefined = new MemoryEventos(), now = NOON) =>
  handle(
    new Request('http://x/eventos', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: typeof body === 'string' ? body : JSON.stringify(body) }),
    noPlacar,
    now,
    eventos,
  );

describe('POST /eventos', () => {
  test('grava um lote valido e responde 200 { gravados: 2 }', async () => {
    const store = new MemoryEventos();
    const res = await post({ player: PLAYER, events: [event(1), event(2, { name: 'sessao', data: { segundos: 42, inicio: 1 } })] }, store);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ gravados: 2 });
    const row = store.rows.get(`${PLAYER}|evento-0002`)!;
    expect(row).toEqual({ player: PLAYER, id: 'evento-0002', name: 'sessao', data: '{"segundos":42,"inicio":1}', time: NOON.getTime(), arrived: NOON.toISOString(), day: '2026-11-23' });
    expect(store.rows.get(`${PLAYER}|evento-0001`)!.data).toBe('{}');
  });

  test('aceita os eventos do ranking', async () => {
    const nomes = ['ranking_aberto', 'ranking_posicao', 'ranking_recusa', 'festa', 'ajuda_aviso'];
    const res = await post({ player: PLAYER, events: nomes.map((name, i) => event(i + 1, { name })) });
    expect(await res.json()).toEqual({ gravados: nomes.length });
  });

  test('reenvio do mesmo lote responde 200 { gravados: 0 } e nao duplica', async () => {
    const store = new MemoryEventos();
    const body = { player: PLAYER, events: [event(1), event(2)] };
    await post(body, store);
    const res = await post(body, store);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ gravados: 0 });
    expect(store.rows.size).toBe(2);
  });

  test('400 formato para envio estragado', async () => {
    const bad: unknown[] = [
      '{quebrado',
      { player: PLAYER, events: 'nada' },
      { player: PLAYER, events: [event(1, { name: 'anuncio' })] },
      { player: PLAYER, events: [event(1, { id: 'curto' })] },
      { player: PLAYER, events: [event(1, { id: 'com espaco 1234' })] },
      { player: PLAYER, events: [event(1, { time: 0 })] },
      { player: PLAYER, events: [event(1, { time: 'ontem' })] },
      { player: PLAYER, events: [event(1, { data: [1, 2] })] },
      { player: PLAYER, events: [event(1, { data: 'texto' })] },
      { player: PLAYER, events: [event(1, { data: { texto: 'x'.repeat(MAX_EVENT_DATA) } })] },
      { player: PLAYER, events: [null] },
    ];
    for (const body of bad) {
      const res = await post(body);
      expect(res.status, JSON.stringify(body).slice(0, 80)).toBe(400);
      expect(await res.json()).toEqual({ error: 'formato' });
    }
  });

  test('400 jogador com codigo fora do formato', async () => {
    for (const player of ['curto', 'com espaco 0123456789abcdef', 12, undefined]) {
      const res = await post({ player, events: [event(1)] });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'jogador' });
    }
  });

  test('413 tamanho com eventos demais ou corpo grande demais', async () => {
    const many = Array.from({ length: MAX_EVENTS + 1 }, (_, i) => event(i));
    expect((await post({ player: PLAYER, events: many })).status).toBe(413);
    const big = JSON.stringify({ player: PLAYER, events: [event(1)], sobra: 'x'.repeat(MAX_BODY) });
    const res = await post(big);
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'tamanho' });
    // 100 eventos cabem
    expect((await post({ player: PLAYER, events: many.slice(0, MAX_EVENTS) })).status).toBe(200);
  });

  test('dia em Brasilia pela hora do aparelho', async () => {
    const store = new MemoryEventos();
    const late = new Date('2026-11-24T01:00:00Z').getTime();
    await post({ player: PLAYER, events: [event(1, { time: late })] }, store, new Date('2026-11-24T02:00:00Z'));
    expect(store.rows.get(`${PLAYER}|evento-0001`)!.day).toBe('2026-11-23');
  });

  test('hora do aparelho mais de 24 h a frente vira a hora de chegada', async () => {
    const store = new MemoryEventos();
    const ahead = NOON.getTime() + 25 * 3600_000;
    const nearly = NOON.getTime() + 23 * 3600_000;
    await post({ player: PLAYER, events: [event(1, { time: ahead }), event(2, { time: nearly })] }, store);
    expect(store.rows.get(`${PLAYER}|evento-0001`)!).toMatchObject({ time: NOON.getTime(), day: '2026-11-23' });
    expect(store.rows.get(`${PLAYER}|evento-0002`)!).toMatchObject({ time: nearly, day: '2026-11-24' });
  });

  test('um evento de 10 dias atras vale (fila offline)', async () => {
    const store = new MemoryEventos();
    const old = NOON.getTime() - 10 * 24 * 3600_000;
    const res = await post({ player: PLAYER, events: [event(1, { time: old })] }, store);
    expect(res.status).toBe(200);
    expect(store.rows.get(`${PLAYER}|evento-0001`)!.day).toBe('2026-11-13');
  });

  test('503 quando o D1 falha', async () => {
    const store = new MemoryEventos();
    store.failing = true;
    const res = await post({ player: PLAYER, events: [event(1)] }, store);
    expect(res.status).toBe(503);
  });

  test('sem a tabela de eventos, /eventos e 404', async () => {
    const res = await handle(new Request('http://x/eventos', { method: 'POST', body: JSON.stringify({ player: PLAYER, events: [event(1)] }) }), noPlacar, NOON);
    expect(res.status).toBe(404);
  });

  test('OPTIONS continua 204 com CORS, e a resposta do POST tambem leva CORS', async () => {
    const res = await handle(new Request('http://x/eventos', { method: 'OPTIONS' }), noPlacar, NOON, new MemoryEventos());
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    const ok = await post({ player: PLAYER, events: [event(1)] });
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });
});
