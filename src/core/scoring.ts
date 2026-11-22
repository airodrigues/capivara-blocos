export const EMPTY_BOARD_BONUS = 1000;
const MAX_MULTIPLIER = 5;
const DRY_MOVES_TO_RESET = 3;

export interface ComboState {
  /** Jogadas com limpeza desde a ultima vez que o combo zerou. */
  combo: number;
  /** Jogadas seguidas sem limpar nada. */
  dry: number;
}

export function comboMultiplier(combo: number): number {
  return Math.min(MAX_MULTIPLIER, 1 + 0.5 * Math.max(0, combo - 1));
}

/** Pontos de uma jogada: 10 por capivara encaixada mais 100 x L² x multiplicador. `combo` ja inclui esta jogada. */
export function moveScore(cells: number, lines: number, combo: number): number {
  return 10 * cells + 100 * lines * lines * comboMultiplier(combo);
}

export function nextCombo(state: ComboState, lines: number): ComboState {
  if (lines > 0) return { combo: state.combo + 1, dry: 0 };
  const dry = Math.min(DRY_MOVES_TO_RESET, state.dry + 1);
  return { combo: dry >= DRY_MOVES_TO_RESET ? 0 : state.combo, dry };
}
