/**
 * As rotas do ranking do Classico (so partidas sem ajuda). O servidor nunca aceita pontuacao pronta: refaz a partida
 * com `refazerClassico` (conferirClassico.ts) e grava os pontos que ele mesmo calculou. Ninguem ve o codigo de outro
 * jogador: as respostas trazem so apelido, posicao e pontos.
 */
import type { Move } from '../../src/core/game';
import { MAX_CORPO_RANKING, MAX_JOGADAS_RANKING } from '../../src/ui/ranking';
import { MAX_TENTATIVAS_APELIDO, sortearApelido } from './apelidos';
import { refazerClassico } from './conferirClassico';
import { nomeDoPeriodo, segundosAteZerar, type Periodo } from './periodos';
import type { RankingStore } from './rankingD1';
import { PLAYER_PATTERN, json, readBody } from './regra';

/** O que o Worker passa ao ranking: onde guardar e, nos testes, um sorteio fixo dos apelidos. */
export interface RankingDeps {
  store: RankingStore;
  rand?: () => number;
}

/** Quantos aparecem no top de cada periodo. */
export const TOP = 10;
const MAX_SEMENTE = 2 ** 32 - 1;

function sorteio(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

const ehJogada = (m: unknown): m is Move =>
  typeof m === 'object' && m !== null && ['tray', 'col', 'row'].every((k) => typeof (m as Record<string, unknown>)[k] === 'number');

/** A chave da partida para a regra "conta uma vez": SHA-256, em hexadecimal, da semente e das jogadas. */
async function chaveDaPartida(seed: number, moves: Move[]): Promise<string> {
  const texto = `${seed}|${moves.map((m) => `${m.tray}${m.col}${m.row}`).join('')}`;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** O apelido do jogador: o que ele ja tem, ou um sorteado agora; null se as tentativas acabaram. */
async function garantirApelido(store: RankingStore, jogador: string, rand: () => number, now: Date): Promise<string | null> {
  const atual = await store.apelidoDe(jogador);
  if (atual !== null) return atual;
  for (let t = 0; t < MAX_TENTATIVAS_APELIDO; t++) {
    const apelido = await store.reservarApelido(jogador, sortearApelido(rand, t), now.toISOString());
    if (apelido !== null) return apelido;
  }
  return null;
}

/**
 * `POST /ranking/score`, com `{ player, seed, moves }`. Respostas:
 * - 200 `{ apelido, pontos, semana: { periodo, posicao, novoMelhor }, ano: { periodo, posicao } }`;
 * - 400 `formato` ou `jogador` (a semente e um inteiro de 0 a 2^32 - 1: `seed + 2^32` refaria a mesma partida com
 *   outra chave e furaria o "conta uma vez"); 413 `tamanho`;
 * - 422 `longa` (mais jogadas que o teto, sem refazer nada), `partida` (nao confere ou nao acabou) ou `repetida`
 *   (o par ja e de outro jogador). O reenvio do mesmo jogador da 200, com a partida contando nos periodos da 1a vez.
 */
export async function postRanking(request: Request, deps: RankingDeps, now: Date): Promise<Response> {
  const texto = await readBody(request, MAX_CORPO_RANKING);
  if (texto === null) return json(413, { error: 'tamanho' });
  let body: Record<string, unknown>;
  try {
    const lido: unknown = JSON.parse(texto);
    if (typeof lido !== 'object' || lido === null) return json(400, { error: 'formato' });
    body = lido as Record<string, unknown>;
  } catch {
    return json(400, { error: 'formato' });
  }
  const { player, seed, moves } = body;
  if (typeof player !== 'string' || !PLAYER_PATTERN.test(player)) return json(400, { error: 'jogador' });
  if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 0 || seed > MAX_SEMENTE) return json(400, { error: 'formato' });
  if (!Array.isArray(moves) || !moves.every(ehJogada)) return json(400, { error: 'formato' });
  if (moves.length > MAX_JOGADAS_RANKING) return json(422, { error: 'longa' });

  const refeita = refazerClassico(seed, moves);
  if (refeita === null || !refeita.over) return json(422, { error: 'partida' });
  const jogadas = moves.map((m) => ({ tray: m.tray, col: m.col, row: m.row }));

  const { store } = deps;
  const aceite = await store.aceitar(
    await chaveDaPartida(seed, jogadas), player, refeita.score, nomeDoPeriodo('semana', now), nomeDoPeriodo('ano', now), now.toISOString(),
  );
  if (aceite.estado === 'outra') return json(422, { error: 'repetida' });
  const apelido = await garantirApelido(store, player, deps.rand ?? sorteio, now);
  if (apelido === null) return json(503, { error: 'apelido' });

  // tambem quando a partida ja era deste jogador: um envio que caiu no meio se completa
  const jogadasTexto = JSON.stringify(jogadas);
  const novoMelhor = await store.guardarMelhor(aceite.semana, player, refeita.score, aceite.criado, seed, jogadasTexto);
  await store.guardarMelhor(aceite.ano, player, refeita.score, aceite.criado, seed, jogadasTexto);
  const semana = await store.posicao(aceite.semana, player);
  const ano = await store.posicao(aceite.ano, player);
  if (!semana || !ano) throw new Error('ranking: o melhor sumiu depois de gravado');
  return json(200, {
    apelido,
    pontos: refeita.score,
    semana: { periodo: aceite.semana, posicao: semana.posicao, novoMelhor },
    ano: { periodo: aceite.ano, posicao: ano.posicao },
  });
}

/**
 * `GET /ranking/top?periodo=semana|ano&player=`: o top 10 do periodo de agora, quanto falta para ele zerar (em
 * segundos), a linha do jogador (`voce`, null se ele nao jogou no periodo) e o apelido dele (null se ainda nao tem).
 * `player` e opcional; fora do formato da 400.
 */
export async function getTop(url: URL, deps: RankingDeps, now: Date): Promise<Response> {
  const periodo = url.searchParams.get('periodo');
  const player = url.searchParams.get('player');
  if (periodo !== 'semana' && periodo !== 'ano') return json(400, { error: 'formato' });
  if (player !== null && !PLAYER_PATTERN.test(player)) return json(400, { error: 'jogador' });
  const nome = nomeDoPeriodo(periodo as Periodo, now);
  const { store } = deps;
  const top = await store.top(nome, TOP);
  const apelido = player === null ? null : await store.apelidoDe(player);
  const minha = player === null ? null : await store.posicao(nome, player);
  return json(200, {
    periodo: nome,
    zeraEm: segundosAteZerar(periodo as Periodo, now),
    top: top.map((l, i) => ({ posicao: i + 1, apelido: l.apelido, pontos: l.pontos, voce: l.jogador === player })),
    voce: minha && apelido !== null ? { apelido, posicao: minha.posicao, pontos: minha.pontos } : null,
    apelido,
  });
}
