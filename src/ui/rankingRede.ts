/**
 * A conversa do jogo com as rotas do ranking (servidor/src/ranking.ts). Sem DOM: o `fetch` entra por parametro,
 * como em placar.ts, e com a mesma espera.
 */
import { join, withTimeout, type Fetch } from './placar';
import { RECUSAS_RANKING, lerResposta, lerTop, type Aba, type EnvioRanking, type RespostaRanking, type RespostaTop } from './ranking';

/** O que o envio deu: a posicao, recusado de vez (com o `error` do servidor), ou sem rede (fica na fila). */
export type RankingOutcome = { kind: 'ok'; resposta: RespostaRanking } | { kind: 'refused'; error: string } | { kind: 'offline' };

async function lerCorpo(pedido: Promise<Response>): Promise<{ status: number; corpo: unknown } | null> {
  try {
    const r = await pedido;
    return { status: r.status, corpo: await r.json() };
  } catch {
    return null;
  }
}

/**
 * Manda uma partida (`POST /ranking/score`). So e recusa a resposta do proprio servidor da tabela `RECUSAS_RANKING`;
 * todo o resto (5xx, erro de rede, demora, 404 de outro lugar no caminho, 200 estragado) e "sem rede".
 */
export async function enviarRanking(base: string, player: string, envio: EnvioRanking, fetcher: Fetch): Promise<RankingOutcome> {
  const body = JSON.stringify({ player, seed: envio.seed, moves: envio.moves });
  const r = await lerCorpo(withTimeout(fetcher, join(base, '/ranking/score'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }));
  if (r === null) return { kind: 'offline' };
  if (r.status === 200) {
    const resposta = lerResposta(r.corpo);
    return resposta ? { kind: 'ok', resposta } : { kind: 'offline' };
  }
  const error = (r.corpo as { error?: unknown } | null)?.error;
  const recusas = RECUSAS_RANKING[r.status];
  return recusas && typeof error === 'string' && recusas.includes(error) ? { kind: 'refused', error } : { kind: 'offline' };
}

/** O top da aba (`GET /ranking/top`), com a linha do jogador quando ele e dado. */
export async function buscarTop(base: string, aba: Aba, player: string | null, fetcher: Fetch): Promise<{ kind: 'ok'; top: RespostaTop } | { kind: 'offline' }> {
  const query = `?periodo=${aba}${player === null ? '' : `&player=${encodeURIComponent(player)}`}`;
  const r = await lerCorpo(withTimeout(fetcher, join(base, `/ranking/top${query}`), { method: 'GET' }));
  if (r === null || r.status !== 200) return { kind: 'offline' };
  const top = lerTop(r.corpo);
  return top ? { kind: 'ok', top } : { kind: 'offline' };
}
