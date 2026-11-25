/**
 * O servidor do Banho do Dia (plano, "Arquitetura tecnica" > "Servidor"), sem a Cloudflare: as rotas, a conferencia
 * do placar e a faixa "melhor que N%". O placar guardado entra por `Placar` (D1 no Worker, memoria nos testes).
 *
 * O servidor nunca aceita pontuacao pronta: ele refaz a partida com `conferirBanho` (conferir.ts), que da o mesmo
 * que `replay(semente, jogadas, 'banho')` do cartao (`verifyBanho`) gastando menos CPU, e grava os pontos que ele
 * mesmo calculou.
 */
import { isDay, parseResult } from '../../src/ui/banho';
import { conferirBanho } from './conferir';
import { parseEventBatch, type Eventos } from './eventos';
import { getTop, postRanking, type RankingDeps } from './ranking';

/** Teto de jogadas de um envio: bem acima de qualquer partida medida (p90 de 161 pecas), e segura a CPU. */
export const MAX_MOVES = 2000;
/** Teto do corpo de um envio, em bytes. */
export const MAX_BODY = 64 * 1024;
/** Com menos jogadores no dia, a faixa nao aparece: com 2 ou 3, "melhor que 50%" nao diz nada. */
export const MIN_PLAYERS = 5;
/** O jogador e um codigo anonimo sorteado no aparelho. */
export const PLAYER_PATTERN = /^[A-Za-z0-9-]{16,64}$/;

/** O dia em Brasilia (UTC-3, sem horario de verao desde 2019), como "2026-11-23". */
export function brasiliaDay(now: Date): string {
  const d = new Date(now.getTime() - 3 * 3600_000);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}`;
}

/**
 * Os dias que o servidor aceita agora: hoje e ontem, em Brasilia. Ontem entra porque o Banho comecado antes da
 * meia-noite vale para o dia em que comecou. Trocar a data do aparelho para longe deixa de dar placar.
 */
export function acceptedDays(now: Date): string[] {
  const today = brasiliaDay(now);
  return [today, brasiliaDay(new Date(now.getTime() - 24 * 3600_000))];
}

/**
 * A faixa: a parte dos outros jogadores do dia que fizeram menos pontos (empate nao conta a favor), arredondada
 * para baixo. Null com menos de `MIN_PLAYERS` jogadores no dia ou quando daria 0%.
 */
export function band(lower: number, total: number): number | null {
  if (total < MIN_PLAYERS) return null;
  const n = Math.floor((100 * lower) / (total - 1));
  return n >= 1 ? Math.min(n, 99) : null;
}

/** O placar guardado. `save` grava so o primeiro envio do jogador no dia e devolve os pontos que ficaram. */
export interface Placar {
  save(entry: { day: string; player: string; score: number; moves: string; at: string }): Promise<number>;
  find(day: string, player: string): Promise<number | null>;
  /** Quantos jogaram o dia e quantos fizeram menos que `score`. */
  count(day: string, score: number): Promise<{ total: number; lower: number }>;
}

/** O que o servidor responde sobre o Banho de um jogador. */
export interface RankAnswer {
  day: string;
  score: number;
  band: number | null;
  players: number;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS } });
}

async function answer(placar: Placar, day: string, score: number): Promise<RankAnswer> {
  const { total, lower } = await placar.count(day, score);
  return { day, score, band: band(lower, total), players: total };
}

/** Le o corpo ate `limit` bytes (`MAX_BODY`, se nao disser); maior que isso, null. */
export async function readBody(request: Request, limit = MAX_BODY): Promise<string | null> {
  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (declared > limit) return null;
  const text = await request.text();
  return new TextEncoder().encode(text).length > limit ? null : text;
}

/**
 * `POST /daily/score`: `{ player, day, seed, score, moves }`. Respostas:
 * - 200 com `RankAnswer` (o primeiro envio do dia vale; o reenvio devolve o que ficou);
 * - 400 envio fora do formato; 413 grande demais; 422 `{ error: 'dia' }` antes de ontem em Brasilia,
 *   `{ error: 'cedo' }` depois de hoje em Brasilia (o jogo tenta de novo mais tarde), ou `{ error: 'partida' }`
 *   partida que nao confere.
 */
async function postScore(request: Request, placar: Placar, now: Date): Promise<Response> {
  const text = await readBody(request);
  if (text === null) return json(413, { error: 'tamanho' });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json(400, { error: 'formato' });
  }
  const player = (body as { player?: unknown } | null)?.player;
  const moves = (body as { moves?: unknown } | null)?.moves;
  if (typeof player !== 'string' || !PLAYER_PATTERN.test(player)) return json(400, { error: 'jogador' });
  if (Array.isArray(moves) && moves.length > MAX_MOVES) return json(413, { error: 'tamanho' });
  const result = parseResult(body);
  if (!result) return json(400, { error: 'formato' });
  // um dia a frente de Brasilia (relogio adiantado, outro fuso): ainda nao, mas vale mais tarde
  if (result.day > brasiliaDay(now)) return json(422, { error: 'cedo' });
  if (!acceptedDays(now).includes(result.day)) return json(422, { error: 'dia' });
  if (!conferirBanho(result)) return json(422, { error: 'partida' });
  const score = await placar.save({
    day: result.day,
    player,
    score: result.score,
    moves: JSON.stringify(result.moves),
    at: now.toISOString(),
  });
  return json(200, await answer(placar, result.day, score));
}

/** `GET /daily/rank?day=&player=`: a faixa de agora do Banho ja enviado. 404 quando o jogador nao enviou esse dia. */
async function getRank(url: URL, placar: Placar): Promise<Response> {
  const day = url.searchParams.get('day');
  const player = url.searchParams.get('player');
  if (!isDay(day) || player === null || !PLAYER_PATTERN.test(player)) return json(400, { error: 'formato' });
  const score = await placar.find(day, player);
  if (score === null) return json(404, { error: 'sem-placar' });
  return json(200, await answer(placar, day, score));
}

/**
 * `POST /eventos`: um lote da medicao (ver eventos.ts). 200 `{ gravados }` (os repetidos nao contam); 400 `formato` ou
 * `jogador`; 413 `tamanho`. O corpo vem como `text/plain`, para o navegador nao fazer a pergunta previa de CORS.
 */
async function postEvents(request: Request, eventos: Eventos, now: Date): Promise<Response> {
  const text = await readBody(request);
  if (text === null) return json(413, { error: 'tamanho' });
  const rows = parseEventBatch(text, now);
  if (rows === 'tamanho') return json(413, { error: 'tamanho' });
  if (typeof rows === 'string') return json(400, { error: rows });
  return json(200, { gravados: await eventos.save(rows) });
}

/**
 * Atende um pedido. Falha do placar, dos eventos ou do ranking (o D1 estourou o limite do dia, por exemplo) da 503,
 * que o jogo trata como sem rede. Sem `eventos`, `/eventos` nao existe (404); sem `ranking`, `/ranking/*` tambem nao.
 */
export async function handle(request: Request, placar: Placar, now: Date, eventos?: Eventos, ranking?: RankingDeps): Promise<Response> {
  const url = new URL(request.url);
  try {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === '/daily/score' && request.method === 'POST') return await postScore(request, placar, now);
    if (url.pathname === '/daily/rank' && request.method === 'GET') return await getRank(url, placar);
    if (url.pathname === '/eventos' && request.method === 'POST' && eventos) return await postEvents(request, eventos, now);
    if (url.pathname === '/ranking/score' && request.method === 'POST' && ranking) return await postRanking(request, ranking, now);
    if (url.pathname === '/ranking/top' && request.method === 'GET' && ranking) return await getTop(url, ranking, now);
    return json(404, { error: 'rota' });
  } catch {
    return json(503, { error: 'placar' });
  }
}
