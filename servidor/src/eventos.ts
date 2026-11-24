/**
 * Os eventos da medicao (`POST /eventos`), sem a Cloudflare: o formato do lote e o que o servidor confere. A tabela
 * entra por `Eventos` (D1 no Worker, memoria nos testes). Ver docs/superpowers/specs/2026-11-23-medicao-design.md.
 *
 * O servidor guarda so o jogador (codigo anonimo), o id, o nome, os dados, a hora do aparelho, a chegada e o dia.
 * Nada de IP, cabecalho, aparelho ou navegador.
 */
import { EVENT_NAMES, type EventName } from '../../src/ui/medicao';
import { PLAYER_PATTERN, brasiliaDay } from './regra';

/** Teto de eventos num lote. */
export const MAX_EVENTS = 100;
/** Teto dos dados de um evento, em bytes do JSON. */
export const MAX_EVENT_DATA = 1024;
/** Uma hora do aparelho mais a frente que isso da chegada vale como relogio errado: fica a hora de chegada. */
const MAX_AHEAD_MS = 24 * 3600_000;
const ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

/** Uma linha da tabela `eventos`. `data` e o JSON dos dados; `day` e o dia de Brasilia de `time`. */
export interface EventRow {
  player: string;
  id: string;
  name: EventName;
  data: string;
  time: number;
  arrived: string;
  day: string;
}

/** A tabela de eventos. `save` ignora (jogador, id) repetido e devolve quantas linhas eram novas. */
export interface Eventos {
  save(rows: EventRow[]): Promise<number>;
}

const isName = (v: unknown): v is EventName => typeof v === 'string' && (EVENT_NAMES as readonly string[]).includes(v);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Le um lote `{ player, events: [{ id, name, time, data? }] }`. Devolve as linhas, 'jogador' para codigo fora do
 * formato, 'formato' para qualquer outro estrago e 'tamanho' para mais de `MAX_EVENTS` eventos.
 */
export function parseEventBatch(text: string, now: Date): EventRow[] | 'formato' | 'jogador' | 'tamanho' {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return 'formato';
  }
  if (!isObject(body)) return 'formato';
  const player = body.player;
  if (typeof player !== 'string' || !PLAYER_PATTERN.test(player)) return 'jogador';
  const events = body.events;
  if (!Array.isArray(events)) return 'formato';
  if (events.length > MAX_EVENTS) return 'tamanho';
  const arrived = now.toISOString();
  const rows: EventRow[] = [];
  for (const e of events) {
    if (!isObject(e)) return 'formato';
    const { id, name, time } = e;
    if (typeof id !== 'string' || !ID_PATTERN.test(id) || !isName(name)) return 'formato';
    if (typeof time !== 'number' || !Number.isFinite(time) || time <= 0) return 'formato';
    const data = e.data === undefined ? {} : e.data;
    if (!isObject(data)) return 'formato';
    const json = JSON.stringify(data);
    if (new TextEncoder().encode(json).length > MAX_EVENT_DATA) return 'formato';
    const at = time > now.getTime() + MAX_AHEAD_MS ? now.getTime() : time;
    rows.push({ player, id, name, data: json, time: at, arrived, day: brasiliaDay(new Date(at)) });
  }
  return rows;
}
