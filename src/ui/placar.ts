/**
 * A conversa do jogo com o servidor do Banho do Dia (servidor/src/regra.ts): manda o resultado terminado e pergunta
 * a faixa de agora. Sem DOM: o `fetch` entra por parametro. O endereco vem de `VITE_SERVIDOR`; sem ele o jogo nao
 * faz nenhuma chamada e o Banho fica como antes, sem faixa.
 */
import { isBand, type BanhoResult } from './banho';

/**
 * O que o envio deu: a faixa (null enquanto o dia tem poucos jogadores), recusado de vez (com o `error` do servidor), ou
 * sem rede (tentar depois).
 */
export type PlacarOutcome = { kind: 'ok'; band: number | null; players: number } | { kind: 'refused'; error: string } | { kind: 'offline' };

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** Quanto o jogo espera uma resposta antes de tratar como sem rede. */
export const PLACAR_TIMEOUT_MS = 8000;

/** Um codigo anonimo para o jogador, sorteado uma vez no aparelho. */
export function newPlayerId(random: () => number = Math.random): string {
  const hex = '0123456789abcdef';
  let id = '';
  for (let i = 0; i < 32; i++) id += hex[Math.floor(random() * 16)];
  return id;
}

/** O codigo guardado vale se tem o formato que o servidor aceita. */
export function isPlayerId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(value);
}

/** As respostas do servidor que dizem "nunca vou aceitar este Banho": codigo e o `error` que ele manda junto. */
const REFUSALS: Record<number, readonly string[]> = {
  400: ['formato', 'jogador'],
  413: ['tamanho'],
  // 'cedo' (dia a frente de Brasilia) nao entra: o mesmo Banho passa a valer horas depois
  422: ['dia', 'partida'],
  404: ['sem-placar'],
};

/**
 * Le a resposta. 200 traz a faixa. So e recusa (o envio deixa de ser tentado) a resposta do proprio servidor que diz
 * que nunca vai aceitar: dia que ja passou, partida que nao confere, envio estragado, ou (na pergunta) Banho que ele
 * nao tem. Todo o resto (5xx, erro de rede, demora, 404/403/429 de outro lugar no caminho, 'cedo') e "sem rede", e o
 * envio fica pendente.
 */
async function outcome(request: Promise<Response>): Promise<PlacarOutcome> {
  let response: Response;
  let body: { band?: unknown; players?: unknown; error?: unknown };
  try {
    response = await request;
    body = (await response.json()) as typeof body;
  } catch {
    return { kind: 'offline' };
  }
  if (typeof body !== 'object' || body === null) return { kind: 'offline' };
  if (response.status === 200) {
    const players = typeof body.players === 'number' && Number.isInteger(body.players) && body.players >= 0 ? body.players : 0;
    return { kind: 'ok', band: isBand(body.band) ? body.band : null, players };
  }
  const refusals = REFUSALS[response.status];
  return refusals && typeof body.error === 'string' && refusals.includes(body.error) ? { kind: 'refused', error: body.error } : { kind: 'offline' };
}

/** O `fetch` com a espera de `PLACAR_TIMEOUT_MS`: passado o tempo, o pedido e abortado (vale como sem rede). */
export function withTimeout(fetcher: Fetch, url: string, init: RequestInit): Promise<Response> {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), PLACAR_TIMEOUT_MS) : null;
  return fetcher(url, controller ? { ...init, signal: controller.signal } : init).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export const join = (base: string, path: string) => `${base.replace(/\/+$/, '')}${path}`;

/** Manda um Banho terminado (`POST /daily/score`). */
export function sendBanho(base: string, player: string, result: BanhoResult, fetcher: Fetch): Promise<PlacarOutcome> {
  const body = JSON.stringify({ player, day: result.day, seed: result.seed, score: result.score, moves: result.moves });
  return outcome(withTimeout(fetcher, join(base, '/daily/score'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }));
}

/** A faixa de agora de um Banho ja enviado (`GET /daily/rank`). */
export function fetchRank(base: string, player: string, day: string, fetcher: Fetch): Promise<PlacarOutcome> {
  const query = `?day=${encodeURIComponent(day)}&player=${encodeURIComponent(player)}`;
  return outcome(withTimeout(fetcher, join(base, `/daily/rank${query}`), { method: 'GET' }));
}
