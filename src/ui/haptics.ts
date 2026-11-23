/**
 * Vibracao curta do aparelho. Funciona no Android; no navegador do iPhone a funcao nao existe e nada acontece.
 * `pattern` e a duracao em milissegundos, ou uma lista vibra, pausa, vibra.
 */
export function buzz(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch {
    /* sem vibracao: o jogo segue igual */
  }
}

/** As tres intensidades do plano: pegar a peca, encaixar e limpar fileira (mais longa com varias de uma vez). */
export const HAPTIC = {
  pick: 8,
  place: 16,
  clear: (lines: number): number | number[] => (lines < 2 ? 28 : [28, 40, 24 + 12 * Math.min(lines, 4)]),
};
