/** Joga partidas com um robo e resume o que saiu delas. */
import { Game, type GameMode, type MoveResult } from '../core/game';
import { createRng } from '../core/rng';
import type { SpawnRules } from '../core/spawner';
import type { Robo } from './robos';

/** Jogadas no maximo por partida: uma versao generosa do gerador com um robo bom poderia nao acabar nunca. */
export const TETO_PADRAO = 3000;
/** Partida com menos jogadas que isto conta como curta no resumo. */
export const CURTA = 30;

export interface Partida {
  jogadas: number;
  pontos: number;
  /** As laranjinhas limpas no tabuleiro. */
  laranjas: number;
  /** Os amigos coletados (o numero de cada um), na ordem em que sairam. */
  amigos: number[];
  /** A partida parou no teto de jogadas, sem acabar. */
  bateuTeto: boolean;
  game: Game;
}

export interface OpcoesDaPartida {
  rules?: SpawnRules;
  mode?: GameMode;
  teto?: number;
  /** Chamada depois de cada jogada (a semana usa para contar as missoes). */
  aoJogar?: (result: MoveResult) => void;
  /**
   * A semente do sorteio do robo, quando nao deve ser a da partida: no Banho todos jogam as mesmas pecas, e cada
   * testador passa a sua para nao jogar igual aos outros.
   */
  sementeDoRobo?: number;
}

/** Uma partida inteira. O sorteio do robo sai da semente da partida (ou de `sementeDoRobo`): e sempre a mesma partida. */
export function jogarPartida(seed: number, robo: Robo, opcoes: OpcoesDaPartida = {}): Partida {
  const game = new Game(seed, opcoes.mode ?? 'classico', opcoes.rules);
  const rng = createRng(((opcoes.sementeDoRobo ?? seed) ^ 0x9e3779b9) >>> 0);
  const teto = opcoes.teto ?? TETO_PADRAO;
  const amigos: number[] = [];
  while (!game.over && game.moves.length < teto) {
    const move = robo(game, rng);
    const result = move ? game.play(move.tray, move.col, move.row) : null;
    if (!result) throw new Error(`O robo nao achou jogada valida na partida ${seed}, que nao acabou`);
    for (const cell of result.cleared) if (cell.friend !== null) amigos.push(cell.friend);
    opcoes.aoJogar?.(result);
  }
  return { jogadas: game.moves.length, pontos: game.score, laranjas: game.oranges, amigos, bateuTeto: !game.over, game };
}

/** `n` partidas nas sementes 7919, 2 x 7919, ...: as mesmas em toda versao do gerador, para a comparacao ser justa. */
export function rodar(n: number, robo: Robo, opcoes: OpcoesDaPartida = {}): Partida[] {
  return Array.from({ length: n }, (_, i) => jogarPartida((i + 1) * 7919, robo, opcoes));
}

export interface Resumo {
  partidas: number;
  jogadas: { p10: number; p50: number; p90: number };
  /** A duracao estimada da partida mediana, em minutos. */
  minutos: { p50: number };
  /** A fracao (de 0 a 1) das partidas com menos de `CURTA` jogadas. */
  curtas: number;
  /** Quantas partidas pararam no teto. */
  noTeto: number;
  /** Medias por partida. */
  laranjas: number;
  amigos: number;
  pontos: { p50: number };
}

/** O valor na fracao `f` (de 0 a 1) da lista, pelo indice floor(f x (n - 1)) da lista em ordem. */
export function percentil(values: number[], f: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(f * (sorted.length - 1))];
}

const media = (values: number[]) => (values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length);

export function resumir(partidas: Partida[], segundosPorJogada: number): Resumo {
  const jogadas = partidas.map((p) => p.jogadas);
  const p50 = percentil(jogadas, 0.5);
  return {
    partidas: partidas.length,
    jogadas: { p10: percentil(jogadas, 0.1), p50, p90: percentil(jogadas, 0.9) },
    minutos: { p50: (p50 * segundosPorJogada) / 60 },
    curtas: partidas.length === 0 ? 0 : jogadas.filter((j) => j < CURTA).length / partidas.length,
    noTeto: partidas.filter((p) => p.bateuTeto).length,
    laranjas: media(partidas.map((p) => p.laranjas)),
    amigos: media(partidas.map((p) => p.amigos.length)),
    pontos: { p50: percentil(partidas.map((p) => p.pontos), 0.5) },
  };
}
