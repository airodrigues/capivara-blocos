/**
 * A medicao da CPU da conferencia do Classico (`npm run cpu`): quanto tempo o servidor gasta para refazer uma partida,
 * e quantas jogadas cabem no limite do Worker. Sem DOM: so o nucleo e `performance.now()`.
 */
import type { Move } from '../core/game';

/** Uma conferencia: refaz a partida da semente com as jogadas. O resultado nao importa aqui, so o tempo. */
export type Conferidor = (seed: number, moves: Move[]) => unknown;

export interface Medida {
  jogadas: number;
  /** A 1a chamada do conferidor nesta partida. */
  frioMs: number;
  /** A pior das chamadas seguintes. */
  piorMs: number;
}

/** Partidas com menos jogadas que isto nao entram no custo por jogada: nelas o custo fixo pesa demais. */
export const JOGADAS_LONGAS = 150;
/** O teto nunca passa deste tanto de vezes a maior partida medida: extrapolar para longe demais nao vale. */
const VEZES_A_MAIOR = 5;

function cronometrar(conferir: Conferidor, seed: number, moves: Move[]): number {
  const inicio = performance.now();
  conferir(seed, moves);
  return performance.now() - inicio;
}

/** Mede cada partida: 1 chamada fria e `repeticoes` seguidas, das quais fica a pior. */
export function medir(partidas: { seed: number; moves: Move[] }[], conferir: Conferidor, repeticoes: number): Medida[] {
  return partidas.map(({ seed, moves }) => {
    const frioMs = cronometrar(conferir, seed, moves);
    let piorMs = 0;
    for (let i = 0; i < repeticoes; i++) piorMs = Math.max(piorMs, cronometrar(conferir, seed, moves));
    return { jogadas: moves.length, frioMs, piorMs };
  });
}

/**
 * Quantas jogadas cabem em `limiteMs`: o custo por jogada e o pior `piorMs / jogadas` das partidas de
 * `JOGADAS_LONGAS` jogadas ou mais; o teto e `(limiteMs - custoFixoMs) / custo`, limitado a 5 vezes a maior partida
 * medida e arredondado para baixo em centenas. Sem partida longa, 0.
 */
export function tetoDeJogadas(medidas: Medida[], limiteMs: number, custoFixoMs: number): number {
  const longas = medidas.filter((m) => m.jogadas >= JOGADAS_LONGAS);
  if (longas.length === 0) return 0;
  const custo = Math.max(...longas.map((m) => m.piorMs / m.jogadas));
  const maior = Math.max(...medidas.map((m) => m.jogadas));
  const teto = Math.min(custo > 0 ? (limiteMs - custoFixoMs) / custo : Infinity, VEZES_A_MAIOR * maior);
  return Math.max(0, Math.floor(teto / 100) * 100);
}
