import { describe, expect, test } from 'vitest';
import type { Move } from '../../src/core/game';
import { guloso, meioTermo } from '../../src/robo/robos';
import { rodar } from '../../src/robo/rodada';
import { MAX_CORPO_RANKING, MAX_JOGADAS_RANKING } from '../../src/ui/ranking';
import { handle, type Placar } from '../../servidor/src/regra';
import { D1Ranking, type RankingStore } from '../../servidor/src/rankingD1';
import { bancoDeTeste } from './sqlite';

const placar: Placar = {
  save: async () => 0,
  find: async () => null,
  count: async () => ({ total: 0, lower: 0 }),
};

/** Partidas inteiras de robo que cabem no teto, da de menos para a de mais pontos. */
const partidas = [...rodar(40, guloso), ...rodar(40, meioTermo(0.1))]
  .filter((p) => p.game.over && p.jogadas <= MAX_JOGADAS_RANKING)
  .map((p) => ({ seed: p.game.seed, moves: p.game.moves, score: p.game.score }))
  .sort((a, b) => a.score - b.score);
const [fraca, media] = [partidas[0], partidas[Math.floor(partidas.length / 2)]];
const forte = partidas[partidas.length - 1];

const jogador = (n: number) => `jogador-${String(n).padStart(10, '0')}`;
/** 24/11/2026 (terca), meio-dia em Brasilia: semana S2026-48. */
const AGORA = new Date('2026-11-24T15:00:00Z');
const SEMANA_QUE_VEM = new Date(AGORA.getTime() + 7 * 86400_000);

/** Um sorteio fixo: sempre o mesmo par, ate o apelido estar tomado e cair no numero. */
const rand = () => 0.5;

function servidor(store: RankingStore = new D1Ranking(bancoDeTeste())) {
  const post = async (body: unknown, now = AGORA) => {
    const r = await handle(
      new Request('http://x/ranking/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) }),
      placar,
      now,
      undefined,
      { store, rand },
    );
    return { status: r.status, json: (await r.json()) as any };
  };
  const top = async (periodo: string, player?: string, now = AGORA) => {
    const r = await handle(new Request(`http://x/ranking/top?periodo=${periodo}${player ? `&player=${player}` : ''}`), placar, now, undefined, { store, rand });
    const texto = await r.text();
    return { status: r.status, texto, json: JSON.parse(texto) as any };
  };
  return { post, top, store };
}

const envio = (n: number, p: { seed: number; moves: Move[] }) => ({ player: jogador(n), seed: p.seed, moves: p.moves });

describe('POST /ranking/score', () => {
  test('a amostra tem partidas de pontos diferentes', () => {
    expect(partidas.length).toBeGreaterThan(10);
    expect(forte.score).toBeGreaterThan(fraca.score);
  });

  test('uma partida inteira da 200, com os pontos do servidor (o score do corpo e ignorado)', async () => {
    const s = servidor();
    const r = await s.post({ ...envio(1, media), score: 999999 });
    expect(r.status).toBe(200);
    expect(r.json.pontos).toBe(media.score);
    expect(r.json.semana).toEqual({ periodo: 'S2026-48', posicao: 1, novoMelhor: true });
    expect(r.json.ano).toEqual({ periodo: 'A2026', posicao: 1 });
    expect(typeof r.json.apelido).toBe('string');
  });

  test('o 1o envio do jogador da apelido novo; os seguintes, o mesmo; dois jogadores, dois apelidos', async () => {
    const s = servidor();
    const a1 = (await s.post(envio(1, fraca))).json.apelido;
    const a2 = (await s.post(envio(1, media))).json.apelido;
    const b = (await s.post(envio(2, forte))).json.apelido;
    expect(a2).toBe(a1);
    // o sorteio fixo da sempre o mesmo par: o 2o jogador so consegue na tentativa 20, com o numero
    expect(b).toBe(`${a1} 2`);
  });

  test('o reenvio do mesmo jogador da 200 com novoMelhor falso', async () => {
    const s = servidor();
    await s.post(envio(1, media));
    const r = await s.post(envio(1, media));
    expect(r.status).toBe(200);
    expect(r.json.semana).toEqual({ periodo: 'S2026-48', posicao: 1, novoMelhor: false });
  });

  test('o reenvio na semana seguinte conta na semana da 1a aceitacao; a semana nova continua sem o jogador', async () => {
    const s = servidor();
    await s.post(envio(1, media));
    const r = await s.post(envio(1, media), SEMANA_QUE_VEM);
    expect(r.status).toBe(200);
    expect(r.json.semana.periodo).toBe('S2026-48');
    expect(r.json.semana.novoMelhor).toBe(false);
    const nova = await s.top('semana', jogador(1), SEMANA_QUE_VEM);
    expect(nova.json.periodo).toBe('S2026-49');
    expect(nova.json.top).toEqual([]);
    expect(nova.json.voce).toBeNull();
  });

  test('o mesmo par mandado por outro jogador da 422 repetida', async () => {
    const s = servidor();
    await s.post(envio(1, media));
    const r = await s.post(envio(2, media));
    expect(r.status).toBe(422);
    expect(r.json).toEqual({ error: 'repetida' });
  });

  test('semente fora de 0 a 2^32 - 1, negativa ou quebrada da 400 formato', async () => {
    const s = servidor();
    for (const seed of [media.seed + 2 ** 32, -1, 1.5, '7', null]) {
      const r = await s.post({ ...envio(1, media), seed });
      expect(r.status).toBe(400);
      expect(r.json).toEqual({ error: 'formato' });
    }
  });

  test('jogadas fora do formato da 400 formato', async () => {
    const s = servidor();
    for (const moves of ['x', [{ tray: 0, col: 0 }], [null], [{ tray: '0', col: 0, row: 0 }]]) {
      expect((await s.post({ ...envio(1, media), moves })).json).toEqual({ error: 'formato' });
    }
    expect((await s.post('nao e json')).json).toEqual({ error: 'formato' });
  });

  test('uma jogada a mais que o teto da 422 longa, sem refazer nada', async () => {
    const s = servidor();
    const moves = Array.from({ length: MAX_JOGADAS_RANKING + 1 }, () => ({ tray: 0, col: 0, row: 0 }));
    const r = await s.post({ player: jogador(1), seed: 1, moves });
    expect(r.status).toBe(422);
    expect(r.json).toEqual({ error: 'longa' });
  });

  test('partida nao acabada ou com uma jogada trocada da 422 partida', async () => {
    const s = servidor();
    expect((await s.post({ ...envio(1, media), moves: media.moves.slice(0, -1) })).json).toEqual({ error: 'partida' });
    const trocada = media.moves.map((m) => ({ ...m }));
    trocada[trocada.length - 1] = { tray: 0, col: 9, row: 9 };
    const r = await s.post({ ...envio(1, media), moves: trocada });
    expect(r.status).toBe(422);
    expect(r.json).toEqual({ error: 'partida' });
  });

  test('corpo grande da 413; jogador fora do formato da 400', async () => {
    const s = servidor();
    const grande = await s.post({ ...envio(1, media), lixo: 'x'.repeat(MAX_CORPO_RANKING) });
    expect(grande.status).toBe(413);
    expect(grande.json).toEqual({ error: 'tamanho' });
    const r = await s.post({ ...envio(1, media), player: 'curto' });
    expect(r.status).toBe(400);
    expect(r.json).toEqual({ error: 'jogador' });
  });

  test('a festa possivel: o 2o jogador passa o 1o e recebe 1o com novoMelhor; o 1o, com partida pior, novoMelhor falso', async () => {
    const s = servidor();
    expect((await s.post(envio(1, media))).json.semana).toEqual({ periodo: 'S2026-48', posicao: 1, novoMelhor: true });
    expect((await s.post(envio(2, forte))).json.semana).toEqual({ periodo: 'S2026-48', posicao: 1, novoMelhor: true });
    expect((await s.post(envio(1, fraca))).json.semana).toEqual({ periodo: 'S2026-48', posicao: 2, novoMelhor: false });
  });

  test('o D1 que falha da 503', async () => {
    const quebrado = new D1Ranking(bancoDeTeste());
    quebrado.aceitar = async () => {
      throw new Error('D1: limite do dia');
    };
    const r = await servidor(quebrado).post(envio(1, media));
    expect(r.status).toBe(503);
  });
});

describe('GET /ranking/top', () => {
  async function doze() {
    const s = servidor();
    for (let i = 1; i <= 12; i++) {
      await s.store.reservarApelido(jogador(i), `Apelido ${i}`, AGORA.toISOString());
      await s.store.guardarMelhor('S2026-48', jogador(i), 100 * i, AGORA.toISOString(), i, '[]');
    }
    return s;
  }

  test('traz 10 no maximo, em ordem, sem nenhum codigo de jogador no JSON', async () => {
    const s = await doze();
    const r = await s.top('semana', jogador(12));
    expect(r.status).toBe(200);
    expect(r.json.periodo).toBe('S2026-48');
    expect(r.json.zeraEm).toBe(5 * 86400 + 12 * 3600);
    expect(r.json.top).toHaveLength(10);
    expect(r.json.top[0]).toEqual({ posicao: 1, apelido: 'Apelido 12', pontos: 1200, voce: true });
    expect(r.json.top[9]).toEqual({ posicao: 10, apelido: 'Apelido 3', pontos: 300, voce: false });
    expect(r.json.voce).toEqual({ apelido: 'Apelido 12', posicao: 1, pontos: 1200 });
    expect(r.json.apelido).toBe('Apelido 12');
    expect(r.texto).not.toContain('jogador-');
  });

  test('o 11o recebe voce com posicao 11; quem nao tem apelido recebe apelido null', async () => {
    const s = await doze();
    const r = await s.top('semana', jogador(2));
    expect(r.json.top.some((l: { voce: boolean }) => l.voce)).toBe(false);
    expect(r.json.voce).toEqual({ apelido: 'Apelido 2', posicao: 11, pontos: 200 });
    const novo = await s.top('semana', jogador(99));
    expect(novo.json.apelido).toBeNull();
    expect(novo.json.voce).toBeNull();
    const semJogador = await s.top('ano');
    expect(semJogador.json).toMatchObject({ periodo: 'A2026', apelido: null, voce: null, top: [] });
  });

  test('periodo ou jogador fora do formato da 400', async () => {
    const s = servidor();
    expect((await s.top('mes')).status).toBe(400);
    expect((await s.top('semana', 'curto')).status).toBe(400);
  });
});
