/**
 * Os periodos do ranking do Classico, no dia de Brasilia (UTC-3, como `brasiliaDay` em regra.ts):
 * - a semana ISO 8601, que comeca na segunda as 0h de Brasilia, com nome `S<ano ISO>-<semana com 2 digitos>`
 *   (`S2026-48`). O ano ISO e o da quinta-feira da semana: de 28/12/2026 a 3/1/2027 e `S2026-53`;
 * - o ano, que comeca em 1o de janeiro as 0h de Brasilia, com nome `A<ano>` (`A2026`).
 */
export type Periodo = 'semana' | 'ano';

const DIA_MS = 86400_000;
const BRASILIA_MS = 3 * 3600_000;

/** O instante em Brasilia, como uma data UTC com os mesmos numeros (dia, hora) que o relogio de Brasilia mostra. */
function emBrasilia(now: Date): Date {
  return new Date(now.getTime() - BRASILIA_MS);
}

/** O dia da semana ISO: segunda 1 ... domingo 7. */
function diaIso(d: Date): number {
  return d.getUTCDay() === 0 ? 7 : d.getUTCDay();
}

function meiaNoite(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function nomeDoPeriodo(periodo: Periodo, now: Date): string {
  const d = emBrasilia(now);
  if (periodo === 'ano') return `A${d.getUTCFullYear()}`;
  const quinta = new Date(meiaNoite(d) + (4 - diaIso(d)) * DIA_MS);
  const anoIso = quinta.getUTCFullYear();
  const semana = 1 + Math.floor((quinta.getTime() - Date.UTC(anoIso, 0, 1)) / (7 * DIA_MS));
  return `S${anoIso}-${String(semana).padStart(2, '0')}`;
}

/** Segundos ate o periodo de agora acabar. Na hora exata da virada, conta o periodo que acabou de comecar. */
export function segundosAteZerar(periodo: Periodo, now: Date): number {
  const d = emBrasilia(now);
  const fim = periodo === 'ano' ? Date.UTC(d.getUTCFullYear() + 1, 0, 1) : meiaNoite(d) + (8 - diaIso(d)) * DIA_MS;
  return Math.ceil((fim - d.getTime()) / 1000);
}
