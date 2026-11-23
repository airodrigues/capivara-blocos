/**
 * Contas dos efeitos visuais, sem depender do PixiJS: da para testar sem tela.
 * Todas sao funcoes fechadas do tempo, para o relogio poder dar saltos grandes (`view.tick(21000)`) sem estourar.
 */

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Movimento de uma particula: sai de (x, y) com velocidade (vx, vy) em pontos por segundo e cai com `gravity`. */
export interface Flight {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
}

/** Onde a particula esta `ms` milissegundos depois de nascer. */
export function flightAt(f: Flight, ms: number): { x: number; y: number } {
  const t = ms / 1000;
  return { x: f.x + f.vx * t, y: f.y + f.vy * t + 0.5 * f.gravity * t * t };
}

/**
 * Mola amortecida para amassar e quicar: comeca em 0, amassa (positivo), estica (negativo) e volta a 0 em p = 1.
 * Quem usa multiplica por uma amplitude: altura = 1 - a * q, largura = 1 + b * q.
 */
export function squashSpring(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  return Math.exp(-4.2 * p) * Math.sin(2 * Math.PI * 1.55 * p) * (1 - p) * 1.9;
}

/** Balanco curto de quem levou um empurrao: vai, volta um pouco para o outro lado e para em p = 1. */
export function wobble(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  return Math.exp(-3.2 * p) * Math.sin(2 * Math.PI * 1.4 * p) * (1 - p) * 1.6;
}

/** Milissegundos por casa de distancia na cascata de limpeza: 8 casas cabem nas 4 notas do arpejo (300 ms). */
export const CASCADE_MS_PER_CELL = 38;

/** Atraso da capivara que esta a (dc, dr) casas da peca encaixada: a limpeza abre em onda a partir da peca. */
export function cascadeDelay(dc: number, dr: number): number {
  return Math.round(Math.hypot(dc, dr) * CASCADE_MS_PER_CELL);
}

/** Teto de particulas de uma limpeza inteira, para o efeito crescer sem pesar em aparelho simples. */
export const BURST_BUDGET = 260;

/** Quantas gotas e brilhos cada capivara limpa solta: cresce com o numero de fileiras e respeita o teto. */
export function burstPlan(cells: number, lines: number): { drops: number; sparks: number } {
  if (cells <= 0) return { drops: 0, sparks: 0 };
  let drops = clamp(4 + 2 * lines, 6, 10);
  let sparks = clamp(1 + lines, 2, 4);
  // cada capivara ainda solta 1 onda e 1 vapor, fora das gotas e dos brilhos
  const perCell = Math.floor(BURST_BUDGET / cells) - 2;
  if (drops + sparks > perCell) {
    sparks = clamp(Math.floor(perCell / 4), 1, sparks);
    drops = Math.max(1, perCell - sparks);
  }
  return { drops, sparks };
}

/** Tamanho do tremor do tabuleiro, em pontos: so a partir de duas fileiras de uma vez. */
export function shakeAmp(lines: number): number {
  return lines < 2 ? 0 : clamp(1.5 + lines, 0, 5.5);
}

/** Deslocamento do tabuleiro `elapsed` ms depois do comeco do tremor; fora da janela e zero. */
export function shakeOffset(elapsed: number, duration: number, amp: number): { x: number; y: number } {
  if (amp <= 0 || elapsed <= 0 || elapsed >= duration) return { x: 0, y: 0 };
  const k = amp * (1 - elapsed / duration) ** 2;
  return { x: k * Math.sin(elapsed * 0.11), y: k * Math.cos(elapsed * 0.087) };
}

/** Palavra grande que comemora varias fileiras de uma vez; com uma so, nenhuma. */
export function lineWord(lines: number): string | null {
  if (lines < 2) return null;
  return lines === 2 ? 'Duplo!' : lines === 3 ? 'Triplo!' : 'Demais!';
}
