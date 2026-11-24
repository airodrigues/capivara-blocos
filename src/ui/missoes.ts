/**
 * As missoes diarias (plano, "Meta-jogo e retencao"): 3 metas simples por dia, cada uma rendendo `MISSION_REWARD`
 * laranjinhas quando cumprida. As 3 do dia saem de um sorteio pela data do aparelho, sempre o mesmo para o mesmo
 * dia, e o progresso soma de uma partida para a outra ate o dia virar. So conta jogada: as ajudas e a jogada guiada
 * nao contam (quem decide e o jogo, que so chama `advanceMissions` numa jogada que vale).
 * Sem DOM: a data entra por parametro, e o painel esta em gameView.ts.
 */
import { createRng } from '../core/rng';
import type { MoveResult } from '../core/game';

export const MISSION_KINDS = ['fileiras', 'combo', 'laranjas', 'pecas', 'pontos', 'dupla'] as const;
export type MissionKind = (typeof MISSION_KINDS)[number];

/** Quantas missoes por dia e quanto cada uma rende (plano, "De onde vem as laranjinhas"). */
export const MISSIONS_PER_DAY = 3;
export const MISSION_REWARD = 10;

/**
 * A meta de cada tipo. Sao estimativas: limpar 20 fileiras e o exemplo do plano, cerca de uma partida boa. Um robo
 * que joga sem planejar faz de 2 a 7 fileiras e de 15 a 25 pecas por partida.
 */
export const MISSION_GOALS: Record<MissionKind, number> = {
  fileiras: 20,
  combo: 3,
  laranjas: 15,
  pecas: 50,
  pontos: 3000,
  dupla: 3,
};

/** O que cada missao pede, na tela. */
export const MISSION_TITLES: Record<MissionKind, string> = {
  fileiras: 'Limpe 20 fileiras',
  combo: 'Faça um combo ×3',
  laranjas: 'Colete 15 laranjinhas',
  pecas: 'Encaixe 50 peças',
  pontos: 'Faça 3.000 pontos',
  dupla: 'Limpe 2 fileiras juntas 3 vezes',
};

export interface Mission {
  kind: MissionKind;
  /** Quanto ja foi feito, de zero ate a meta. */
  progress: number;
  /** As laranjinhas da missao ja foram para a carteira. */
  paid: boolean;
}

/** As missoes de um dia (`day` no formato de `dayKey`). */
export interface MissionDay {
  day: string;
  missions: Mission[];
}

/** O que uma jogada traz para as missoes: e parte de `MoveResult`. */
export type MissionMove = Pick<MoveResult, 'lines' | 'combo' | 'orangesGained' | 'scoreGained'>;

/** O dia de uma data no relogio do aparelho, como "2026-11-23". E a data local, nao a de Greenwich. */
export function dayKey(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Um numero tirado do texto do dia, para semear o sorteio (FNV-1a). */
function daySeed(day: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < day.length; i++) h = Math.imul(h ^ day.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** As 3 missoes do dia: sorteio pela data, sempre o mesmo para o mesmo dia, sem repetir tipo. */
export function drawMissions(day: string): MissionKind[] {
  const rng = createRng(daySeed(day));
  const kinds: MissionKind[] = [...MISSION_KINDS];
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  return kinds.slice(0, MISSIONS_PER_DAY);
}

/** O dia comecando: as missoes do sorteio, sem progresso. */
export function freshMissions(day: string): MissionDay {
  return { day, missions: drawMissions(day).map((kind) => ({ kind, progress: 0, paid: false })) };
}

/** Um inteiro de zero ate a meta; o que nao for numero vale zero. */
const clampProgress = (value: unknown, goal: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(goal, Math.max(0, Math.floor(value))) : 0;

/**
 * Le as missoes guardadas no aparelho para o dia `day`. Sem nada guardado, com texto que nao se entende, com outro
 * dia (o dia virou) ou com outras missoes que nao as do sorteio, o dia comeca do zero. O progresso fica entre zero e
 * a meta, e a missao paga conta como cumprida.
 */
export function parseMissions(text: string | null, day: string): MissionDay {
  const fresh = freshMissions(day);
  if (text === null) return fresh;
  let saved: unknown;
  try {
    saved = JSON.parse(text);
  } catch {
    return fresh;
  }
  if (typeof saved !== 'object' || saved === null) return fresh;
  const { day: savedDay, missions } = saved as { day?: unknown; missions?: unknown };
  if (savedDay !== day || !Array.isArray(missions) || missions.length !== fresh.missions.length) return fresh;
  const out: Mission[] = [];
  for (let i = 0; i < fresh.missions.length; i++) {
    const item: unknown = missions[i];
    const kind = fresh.missions[i].kind;
    if (typeof item !== 'object' || item === null || (item as { kind?: unknown }).kind !== kind) return fresh;
    const { progress, paid } = item as { progress?: unknown; paid?: unknown };
    const goal = MISSION_GOALS[kind];
    const isPaid = paid === true;
    out.push({ kind, progress: isPaid ? goal : clampProgress(progress, goal), paid: isPaid });
  }
  return { day, missions: out };
}

/** O texto que fica guardado no aparelho. */
export function serializeMissions(state: MissionDay): string {
  return JSON.stringify(state);
}

/** Um numero que so soma: o que nao e numero positivo vale zero. */
const gain = (value: number): number => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/** O progresso de uma missao depois da jogada. */
function progressAfter(mission: Mission, move: MissionMove): number {
  const lineCount = move.lines.rows.length + move.lines.cols.length;
  switch (mission.kind) {
    case 'fileiras':
      return mission.progress + lineCount;
    case 'combo':
      // o combo e o maior que uma jogada com limpeza alcancou, nao uma soma. A jogada seca carrega o combo de antes
      // (ele so zera depois de 3 secas) e nao conta: e na limpeza que a tela mostra "Combo xN"
      return lineCount > 0 ? Math.max(mission.progress, gain(move.combo)) : mission.progress;
    case 'laranjas':
      return mission.progress + gain(move.orangesGained);
    case 'pecas':
      return mission.progress + 1;
    case 'pontos':
      return mission.progress + gain(move.scoreGained);
    case 'dupla':
      return mission.progress + (lineCount >= 2 ? 1 : 0);
  }
}

/**
 * Soma uma jogada nas missoes do dia. Devolve o estado novo (o recebido nao muda) e as missoes que esta jogada
 * cumpriu, cada uma uma vez so: elas ja saem marcadas como pagas, e quem chama poe as laranjinhas na carteira.
 */
export function advanceMissions(state: MissionDay, move: MissionMove): { state: MissionDay; completed: MissionKind[] } {
  const completed: MissionKind[] = [];
  const missions = state.missions.map((mission) => {
    if (mission.paid) return { ...mission };
    const goal = MISSION_GOALS[mission.kind];
    const progress = Math.min(goal, progressAfter(mission, move));
    const done = progress >= goal;
    if (done) completed.push(mission.kind);
    return { kind: mission.kind, progress, paid: done };
  });
  return { state: { day: state.day, missions }, completed };
}
