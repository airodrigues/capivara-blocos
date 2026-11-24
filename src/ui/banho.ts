/**
 * O Banho do Dia no aparelho (plano, "Modos" e "Meta-jogo e retencao"): a mesma sequencia de pecas para todo mundo
 * no dia, tirada de uma semente pela data local; 1 tentativa por dia, sem ajudas; `BANHO_REWARD` laranjinhas ao
 * terminar; o resultado e a sequencia de dias seguidos ficam guardados. O servidor (placar, faixa "melhor que N%")
 * ainda nao existe: o resultado guarda semente e jogadas para ele poder refazer a partida com `replay`.
 * Sem DOM: a data entra por parametro, e os paineis estao em gameView.ts.
 */
import { Game, replay, type GameSnapshot, type Move } from '../core/game';

/** Laranjinhas do Banho do Dia concluido (plano, "De onde vem as laranjinhas"). */
export const BANHO_REWARD = 20;

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** O dia esta no formato de `dayKey` ("2026-11-23") e existe no calendario. */
export function isDay(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = DAY_PATTERN.exec(value);
  if (!m) return false;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return date.getUTCFullYear() === Number(m[1]) && date.getUTCMonth() === Number(m[2]) - 1 && date.getUTCDate() === Number(m[3]);
}

/** A semente do Banho de um dia (FNV-1a do texto do dia, com um prefixo que separa do sorteio das missoes). */
export function banhoSeed(day: string): number {
  const text = `banho:${day}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** O dia anterior, pela conta do calendario (nao por milissegundos, que erram na troca de horario de verao). */
export function previousDay(day: string): string {
  const m = DAY_PATTERN.exec(day)!;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1));
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${two(date.getUTCMonth() + 1)}-${two(date.getUTCDate())}`;
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** O dia curto, como "23/11". */
export function shortDay(day: string): string {
  const m = DAY_PATTERN.exec(day);
  return m ? `${m[3]}/${m[2]}` : day;
}

/** O dia por extenso, como "23 de novembro". */
export function longDay(day: string): string {
  const m = DAY_PATTERN.exec(day);
  return m ? `${Number(m[3])} de ${MONTHS[Number(m[2]) - 1]}` : day;
}

/** Um Banho terminado: o dia, a semente, os pontos e as jogadas (para o cartao e o servidor refazerem a partida). */
export interface BanhoResult {
  day: string;
  seed: number;
  score: number;
  moves: Move[];
}

/**
 * O que fica guardado do Banho: o ultimo terminado, o melhor de todos e os dias seguidos ate o ultimo.
 * Com o servidor: `band` e a faixa "melhor que N%" do ultimo (null enquanto nao ha), e `pending` diz que o ultimo
 * ainda espera ser enviado. Guardados de antes do servidor nao tem os dois: valem sem faixa e sem envio pendente.
 */
export interface BanhoState {
  last: BanhoResult | null;
  best: number;
  streak: number;
  band?: number | null;
  pending?: boolean;
}

export function emptyBanho(): BanhoState {
  return { last: null, best: 0, streak: 0 };
}

const wholeNumber = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** A faixa vale de 1 a 99: "melhor que 0%" nao aparece, e ninguem e melhor que 100% (os outros incluem empates). */
export function isBand(value: unknown): value is number {
  return wholeNumber(value) && value >= 1 && value <= 99;
}

function parseMove(value: unknown): Move | null {
  if (typeof value !== 'object' || value === null) return null;
  const { tray, col, row } = value as { tray?: unknown; col?: unknown; row?: unknown };
  if (!wholeNumber(tray) || tray > 2 || !wholeNumber(col) || !wholeNumber(row)) return null;
  return { tray, col, row };
}

/** Le um resultado do Banho (do aparelho ou do que chega ao servidor). Fora do formato: null. */
export function parseResult(value: unknown): BanhoResult | null {
  if (typeof value !== 'object' || value === null) return null;
  const { day, seed, score, moves } = value as { day?: unknown; seed?: unknown; score?: unknown; moves?: unknown };
  if (!isDay(day) || !wholeNumber(seed) || !wholeNumber(score) || !Array.isArray(moves)) return null;
  const parsed = moves.map(parseMove);
  if (parsed.some((m) => m === null)) return null;
  return { day, seed, score, moves: parsed as Move[] };
}

/**
 * Le o Banho guardado no aparelho. Nada guardado ou texto que nao se entende: comeca do zero. Cada parte vale por
 * si: um ultimo Banho estragado some (e com ele os dias seguidos), um melhor estragado vira zero.
 */
export function parseBanho(text: string | null): BanhoState {
  if (text === null) return emptyBanho();
  let saved: unknown;
  try {
    saved = JSON.parse(text);
  } catch {
    return emptyBanho();
  }
  if (typeof saved !== 'object' || saved === null) return emptyBanho();
  const { last, best, streak, band, pending } = saved as { last?: unknown; best?: unknown; streak?: unknown; band?: unknown; pending?: unknown };
  const result = parseResult(last);
  const state: BanhoState = {
    last: result,
    best: Math.max(wholeNumber(best) ? best : 0, result?.score ?? 0),
    streak: result ? (wholeNumber(streak) && streak > 0 ? streak : 1) : 0,
  };
  if (result) {
    state.band = isBand(band) ? band : null;
    state.pending = pending === true;
  }
  return state;
}

export function serializeBanho(state: BanhoState): string {
  return JSON.stringify(state);
}

/** O Banho do dia `day` ja foi jogado ate o fim. */
export function playedOn(state: BanhoState, day: string): boolean {
  return state.last?.day === day;
}

/**
 * Guarda um Banho terminado. A sequencia soma 1 quando o anterior foi no dia de antes e recomeca em 1 se pulou dia.
 * O mesmo dia nao entra duas vezes (vale o primeiro): o estado volta igual, e quem chama sabe que nao deve pagar.
 */
export function finishBanho(state: BanhoState, result: BanhoResult): BanhoState {
  if (state.last?.day === result.day) return state;
  const streak = state.last && state.last.day === previousDay(result.day) ? state.streak + 1 : 1;
  return {
    last: { day: result.day, seed: result.seed, score: result.score, moves: result.moves.map((m) => ({ ...m })) },
    best: Math.max(state.best, result.score),
    streak,
    band: null,
    pending: true,
  };
}

/**
 * A resposta do servidor sobre o Banho de `day`: guarda a faixa (null: ainda sem faixa) e tira o envio pendente.
 * Se o ultimo Banho guardado ja e de outro dia, a resposta chegou tarde e o estado volta igual.
 */
export function settleBanho(state: BanhoState, day: string, band: number | null): BanhoState {
  if (state.last?.day !== day) return state;
  return { ...state, band: isBand(band) ? band : null, pending: false };
}

/**
 * A partida de um resultado, refeita por `replay(semente, jogadas, 'banho')`, quando ela confere: a semente e a do
 * dia, as jogadas cabem, a partida acabou e os pontos batem. Senao, null. O cartao e o servidor usam a mesma conta.
 */
export function verifyBanho(result: BanhoResult): Game | null {
  if (result.seed !== banhoSeed(result.day)) return null;
  let game: Game;
  try {
    game = replay(result.seed, result.moves, 'banho');
  } catch {
    return null;
  }
  return game.over && game.score === result.score ? game : null;
}

/** Os dias seguidos que ainda valem em `today`: o ultimo Banho foi hoje ou ontem. Pulou um dia, zera. */
export function streakOn(state: BanhoState, today: string): number {
  if (!state.last || !isDay(today)) return 0;
  return state.last.day === today || state.last.day === previousDay(today) ? state.streak : 0;
}

/** O Banho em andamento guardado no aparelho: o dia em que comecou e a partida. */
export interface BanhoInProgress {
  day: string;
  game: Game;
}

/**
 * Le o Banho em andamento. So vale uma partida do modo Banho, ainda nao acabada, com o dia certo e a semente desse
 * dia; o resto (nada guardado, texto estragado, partida do Classico) da null.
 */
export function parseBanhoGame(text: string | null): BanhoInProgress | null {
  if (text === null) return null;
  try {
    const saved = JSON.parse(text) as { day?: unknown; game?: unknown };
    if (!isDay(saved.day) || typeof saved.game !== 'object' || saved.game === null) return null;
    const snapshot = saved.game as GameSnapshot;
    if (snapshot.mode !== 'banho' || snapshot.seed !== banhoSeed(saved.day)) return null;
    const game = Game.restore(snapshot);
    return game.over ? null : { day: saved.day, game };
  } catch {
    return null;
  }
}

export function serializeBanhoGame(day: string, game: Game): string {
  return JSON.stringify({ day, game: game.snapshot() });
}
