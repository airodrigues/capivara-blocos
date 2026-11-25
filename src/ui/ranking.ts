/**
 * O ranking do Classico no aparelho: so partidas sem ajuda, conferidas pelo servidor (servidor/src/ranking.ts).
 * Sem DOM e sem rede (a conversa com o servidor fica em rankingRede.ts): o registro da partida, a fila de envios, a
 * leitura das respostas e os textos. O servidor importa este arquivo pelos tetos, entao aqui so entram tipos do jogo.
 */
import type { Game, Move } from '../core/game';

/**
 * Jogadas no maximo de uma partida mandada ao ranking. O servidor refaz a partida (servidor/src/conferirClassico.ts)
 * e tem 10 ms de CPU no plano gratis da Cloudflare; o Worker recem-aberto refaz a frio.
 * Medicao de 24/11/2026 (`npm run cpu -- --conferidor enxuto`, a 1a chamada num processo novo do Node, pior de 7):
 * 299 jogadas em 2,3 ms, 626 em 3,3 ms, 998 em 3,7 ms. Pela calibracao com o Banho (2,1 ms locais contra ate 7 ms no
 * Worker, razao 3,4x), o limite local e 2,38 ms: o teto e 300. Nos robos, 83 de 2.000 partidas passam de 300 jogadas.
 * O dono escolheu 300 e medir no Worker de verdade na publicacao.
 * No Worker publicado (25/11/2026, `wrangler tail`, partidas com a ultima jogada invalida), a CPU por pedido foi de
 * 1 a 12 ms em 299 jogadas (10 a 12 ms com o Worker frio) e de 0 a 6 ms em 200. O dono baixou o teto para 200.
 * Nos robos, 230 de 2.000 partidas passam de 200 jogadas. Com o Workers Paid (US$ 5/mes), o teto pode subir.
 */
export const MAX_JOGADAS_RANKING = 200;
/** O maior corpo aceito em `POST /ranking/score`: cerca de 32 bytes por jogada, mais o resto. */
export const MAX_CORPO_RANKING = 32 * MAX_JOGADAS_RANKING + 1024;

/** As abas da tela do ranking (o jogo nao importa os periodos do servidor). */
export type Aba = 'semana' | 'ano';

/** O registro da partida em andamento: a semente, a impressao do nucleo quando ela comecou e se ainda vale. */
export interface RegistroDaPartida {
  seed: number;
  nucleo: string;
  vale: boolean;
}
export const REGISTRO_KEY = 'capivara-blocos.ranking-partida';

/** Uma partida terminada esperando a vez de ir ao servidor. `fim` e a hora do fim; `tentativas`, os envios sem rede. */
export interface EnvioRanking {
  seed: number;
  moves: Move[];
  pontos: number;
  nucleo: string;
  fim: number;
  tentativas: number;
}
export const FILA_KEY = 'capivara-blocos.ranking-fila';
/** O apelido que o servidor devolveu. */
export const APELIDO_KEY = 'capivara-blocos.ranking-apelido';
/** O aviso de uma partida que ficou fora (recusa, versao antiga), mostrado uma vez na tela do ranking. */
export const AVISO_KEY = 'capivara-blocos.ranking-aviso';
/** Partidas na fila, no maximo: cheia, sai a de menos pontos. */
export const MAX_FILA = 20;
/** Uma partida terminada ha mais que isso nao vai mais: sai da fila sem mensagem. */
export const VENCE_MS = 7 * 86400_000;

export interface RespostaRanking {
  apelido: string;
  pontos: number;
  semana: { periodo: string; posicao: number; novoMelhor: boolean };
  ano: { periodo: string; posicao: number };
}

export interface LinhaTop {
  posicao: number;
  apelido: string;
  pontos: number;
  voce: boolean;
}

/** O `GET /ranking/top`: o top 10 do periodo, quanto falta para zerar (s), a linha do jogador e o apelido dele. */
export interface RespostaTop {
  periodo: string;
  zeraEm: number;
  top: LinhaTop[];
  voce: { apelido: string; posicao: number; pontos: number } | null;
  apelido: string | null;
}

export const TEXTOS_RANKING = {
  aviso: 'Esta partida sai do ranking. Usar a ajuda?',
  usar: 'Usar',
  cancelar: 'Cancelar',
  comAjuda: 'Partida com ajuda: fora do ranking',
  versao: 'Partida de uma versão antiga do jogo: ficou fora do ranking',
  longa: 'Partida longa demais para o ranking por enquanto',
  repetida: 'Esta partida já estava no ranking',
  semRede: 'Entra no ranking quando a conexão voltar',
  atualize: 'Atualize o app para entrar no ranking',
  semApelido: 'Jogue uma partida sem ajuda para entrar no ranking',
  rodape: 'Só partidas do Clássico sem ajuda.',
  semConexao: 'Sem conexão',
  tentarDeNovo: 'Tentar de novo',
  verRanking: 'Ver ranking',
  primeiro: '1º lugar da semana!',
} as const;

/** O aviso do reviver numa partida que ja conta no ranking. */
export function textoReviver(pontos: number): string {
  return `Seus ${pontos.toLocaleString('pt-BR')} pontos já contam no ranking. O que vier depois do reviver não conta. Reviver?`;
}

const ehInteiro = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function lerJson(texto: string | null): unknown {
  if (texto === null) return null;
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

export function lerRegistro(texto: string | null): RegistroDaPartida | null {
  const d = lerJson(texto);
  if (!ehObjeto(d) || !ehInteiro(d.seed) || typeof d.nucleo !== 'string' || typeof d.vale !== 'boolean') return null;
  return { seed: d.seed, nucleo: d.nucleo, vale: d.vale };
}

/**
 * A partida vale para o ranking: ha registro dela (da mesma semente), sem ajuda, do Classico, acabada e com pontos.
 * Sem registro nao vale: a estreia, o "Como jogar" e a partida salva antes desta versao (que pode ter usado ajuda
 * sem deixar rastro) ficam de fora, sem aviso.
 */
export function valeParaRanking(registro: RegistroDaPartida | null, game: Game): boolean {
  return registro !== null && registro.seed === game.seed && registro.vale && game.mode === 'classico' && game.over && game.score > 0;
}

function lerEnvio(d: unknown): EnvioRanking | null {
  if (!ehObjeto(d) || !ehInteiro(d.seed) || !ehInteiro(d.pontos) || typeof d.nucleo !== 'string' || typeof d.fim !== 'number') return null;
  if (!ehInteiro(d.tentativas) || !Array.isArray(d.moves)) return null;
  const moves: Move[] = [];
  for (const m of d.moves) {
    if (!ehObjeto(m) || !ehInteiro(m.tray) || !ehInteiro(m.col) || !ehInteiro(m.row)) return null;
    moves.push({ tray: m.tray, col: m.col, row: m.row });
  }
  return { seed: d.seed, moves, pontos: d.pontos, nucleo: d.nucleo, fim: d.fim, tentativas: d.tentativas };
}

export function lerFila(texto: string | null): EnvioRanking[] {
  const d = lerJson(texto);
  if (!Array.isArray(d)) return [];
  return d.map(lerEnvio).filter((e): e is EnvioRanking => e !== null);
}

/** Poe a partida na fila. A mesma semente nao entra de novo; com a fila cheia, sai a de menos pontos. */
export function enfileirar(fila: EnvioRanking[], envio: EnvioRanking): EnvioRanking[] {
  if (fila.some((e) => e.seed === envio.seed)) return fila;
  const nova = [...fila, envio];
  if (nova.length <= MAX_FILA) return nova;
  let menor = 0;
  for (let i = 1; i < nova.length; i++) if (nova[i].pontos < nova[menor].pontos) menor = i;
  return nova.filter((_, i) => i !== menor);
}

export type MotivoDescarte = 'vencida' | 'versao' | 'longa';

/** A partida de semente `seed` ainda espera envio na fila. */
export function naFila(fila: EnvioRanking[], seed: number): boolean {
  return fila.some((e) => e.seed === seed);
}

/**
 * A proxima partida a mandar e as que saem da fila sem ir. Vai primeiro a de menos tentativas sem rede e, entre
 * elas, a mais antiga: uma partida que o servidor nunca responde (o Worker cortado por CPU parece "sem rede") nao
 * trava as outras ate vencer. As que saem sem ir:
 * - `vencida`: terminada ha mais de 7 dias. Sai sem mensagem; quem chama so registra o evento se ela ja foi tentada
 *   (`tentativas > 0`), para um teto errado no Worker (que parece "sem rede") nao esconder partidas boas;
 * - `versao`: comecou com outra impressao do nucleo; o servidor de agora nao refaz mais;
 * - `longa`: mais jogadas que `MAX_JOGADAS_RANKING`.
 * A enviada continua na fila devolvida: so sai quando o servidor responder.
 */
export function proximoEnvio(
  fila: EnvioRanking[],
  agora: number,
  nucleo: string,
): { envio: EnvioRanking | null; fila: EnvioRanking[]; descartes: { envio: EnvioRanking; motivo: MotivoDescarte }[] } {
  const descartes: { envio: EnvioRanking; motivo: MotivoDescarte }[] = [];
  const ficam: EnvioRanking[] = [];
  for (const e of fila) {
    if (agora - e.fim > VENCE_MS) descartes.push({ envio: e, motivo: 'vencida' });
    else if (e.nucleo !== nucleo) descartes.push({ envio: e, motivo: 'versao' });
    else if (e.moves.length > MAX_JOGADAS_RANKING) descartes.push({ envio: e, motivo: 'longa' });
    else ficam.push(e);
  }
  const antes = (a: EnvioRanking, b: EnvioRanking) => a.tentativas < b.tentativas || (a.tentativas === b.tentativas && a.fim < b.fim);
  const envio = ficam.reduce<EnvioRanking | null>((a, b) => (a === null || antes(b, a) ? b : a), null);
  return { envio, fila: ficam, descartes };
}

export function lerResposta(dado: unknown): RespostaRanking | null {
  if (!ehObjeto(dado) || typeof dado.apelido !== 'string' || !ehInteiro(dado.pontos)) return null;
  const { semana, ano } = dado;
  if (!ehObjeto(semana) || typeof semana.periodo !== 'string' || !ehInteiro(semana.posicao) || typeof semana.novoMelhor !== 'boolean') return null;
  if (!ehObjeto(ano) || typeof ano.periodo !== 'string' || !ehInteiro(ano.posicao)) return null;
  return {
    apelido: dado.apelido,
    pontos: dado.pontos,
    semana: { periodo: semana.periodo, posicao: semana.posicao, novoMelhor: semana.novoMelhor },
    ano: { periodo: ano.periodo, posicao: ano.posicao },
  };
}

export function lerTop(dado: unknown): RespostaTop | null {
  if (!ehObjeto(dado) || typeof dado.periodo !== 'string' || typeof dado.zeraEm !== 'number' || !Array.isArray(dado.top)) return null;
  if (dado.apelido !== null && typeof dado.apelido !== 'string') return null;
  const top: LinhaTop[] = [];
  for (const l of dado.top) {
    if (!ehObjeto(l) || !ehInteiro(l.posicao) || typeof l.apelido !== 'string' || !ehInteiro(l.pontos) || typeof l.voce !== 'boolean') return null;
    top.push({ posicao: l.posicao, apelido: l.apelido, pontos: l.pontos, voce: l.voce });
  }
  let voce: RespostaTop['voce'] = null;
  if (dado.voce !== null) {
    const v = dado.voce;
    if (!ehObjeto(v) || typeof v.apelido !== 'string' || !ehInteiro(v.posicao) || !ehInteiro(v.pontos)) return null;
    voce = { apelido: v.apelido, posicao: v.posicao, pontos: v.pontos };
  }
  return { periodo: dado.periodo, zeraEm: dado.zeraEm, top, voce, apelido: dado.apelido as string | null };
}

/** As respostas do servidor que dizem "nunca vou aceitar esta partida": codigo e o `error` que ele manda junto. */
export const RECUSAS_RANKING: Record<number, readonly string[]> = {
  400: ['formato', 'jogador'],
  413: ['tamanho'],
  422: ['partida', 'longa', 'repetida'],
};

/**
 * A mensagem de uma partida que ficou fora. Um jogo honesto so recebe `partida`, `formato` ou `jogador` quando o
 * servidor esta noutra versao do nucleo: por isso eles dao o texto da versao antiga.
 */
export function mensagemDaRecusa(motivo: string): string {
  if (motivo === 'longa' || motivo === 'tamanho') return TEXTOS_RANKING.longa;
  if (motivo === 'repetida') return TEXTOS_RANKING.repetida;
  return TEXTOS_RANKING.versao;
}

/**
 * A festa so sai com a resposta da partida que esta no painel de fim aberto, e so quando ela pos o jogador em 1o
 * da semana passando o proprio melhor. Resposta que chega tarde, ou de um envio da fila, nao festeja. O painel da
 * continuacao revivida tem a mesma semente, mas diz "Partida com ajuda": tambem nao festeja.
 */
export function festejar(resposta: RespostaRanking, envio: EnvioRanking, painelAberto: { seed: number; revivida: boolean } | null): boolean {
  return painelAberto !== null && !painelAberto.revivida && painelAberto.seed === envio.seed && resposta.semana.posicao === 1 && resposta.semana.novoMelhor;
}

export function textoPosicao(posicao: number): string {
  return `${posicao}º na semana`;
}

/** "zera em N dias" ou "em N horas" (para cima), ou "em menos de 1 hora". */
export function textoZera(segundos: number): string {
  if (segundos < 3600) return 'zera em menos de 1 hora';
  if (segundos < 86400) {
    const h = Math.ceil(segundos / 3600);
    return `zera em ${h} ${h === 1 ? 'hora' : 'horas'}`;
  }
  const d = Math.floor(segundos / 86400);
  return `zera em ${d} ${d === 1 ? 'dia' : 'dias'}`;
}

export interface LinhaDoRanking {
  posicao: number;
  apelido: string;
  /** Os pontos ja escritos ("12.480"). */
  pontos: string;
  voce: boolean;
  /** A linha a mais, embaixo, do jogador fora do top. */
  extra: boolean;
}

/** As linhas da tela: o top, com o jogador destacado; fora do top, ele vem numa linha a mais. */
export function linhasDoRanking(top: RespostaTop): LinhaDoRanking[] {
  const fmt = (n: number) => n.toLocaleString('pt-BR');
  const linhas = top.top.map((l) => ({ posicao: l.posicao, apelido: l.apelido, pontos: fmt(l.pontos), voce: l.voce, extra: false }));
  if (top.voce && !top.top.some((l) => l.voce)) {
    linhas.push({ posicao: top.voce.posicao, apelido: top.voce.apelido, pontos: fmt(top.voce.pontos), voce: true, extra: true });
  }
  return linhas;
}
