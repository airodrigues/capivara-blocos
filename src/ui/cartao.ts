/**
 * O cartao do Banho do Dia (plano, "Meta-jogo e retencao"): uma imagem gerada no aparelho, com a pontuacao e o
 * desenho final do tabuleiro, para mandar no WhatsApp. A faixa "melhor que N%" vem do servidor e entra quando ja chegou.
 * Aqui fica o que vai no cartao, tirado so do Banho guardado (`BanhoState`): o fim do Banho e o painel de "ja jogado
 * hoje" fazem o mesmo cartao. Sem DOM e sem Pixi: o desenho e o compartilhar estao em cartaoTela.ts.
 */
import type { Cell } from '../core/board';
import { SIZE } from '../core/board';
import { friendByNumber } from './album';
import { accessoryFor, type Accessory } from './bando';
import { isBand, longDay, shortDay, verifyBanho, type BanhoState } from './banho';
import { TONE_NAMES } from './layout';

/** O cartao em pixels: retrato 4:5, que o WhatsApp mostra inteiro na conversa. */
export const CARD = { w: 1080, h: 1350 };

/**
 * Onde fica cada parte do cartao, em pixels: `y` e o meio da linha de texto e `size` o corpo da letra.
 * O tabuleiro tem as proporcoes do jogo (casa de 44 pontos, passo de 46, moldura de 8 em volta) em 96 / 100 / 16.
 */
export const CARD_LAYOUT = {
  title: { y: 100, size: 64 },
  date: { y: 162, size: 38 },
  score: { y: 262, size: 124 },
  record: { y: 344, size: 40 },
  board: { frame: { x: 126, y: 384, w: 828, h: 828, r: 36 }, cell: 96, step: 100, pad: 16 },
  streak: { y: 1262, size: 42 },
  footer: { y: 1316, size: 34 },
} as const;

/**
 * Com "Seu melhor Banho!" e a faixa juntos, a faixa ganha a sua linha e o tabuleiro encolhe um pouco (casa 90,
 * passo 94, as mesmas proporcoes). So com um dos dois, ele fica na linha do recorde e o resto nao muda.
 */
export const CARD_LAYOUT_BOTH = {
  record: { y: 350, size: 40 },
  band: { y: 400, size: 38 },
  board: { frame: { x: 150, y: 436, w: 780, h: 780, r: 34 }, cell: 90, step: 94, pad: 16 },
} as const;

/** As linhas do recorde e da faixa (null: a linha nao aparece) e o tabuleiro de um cartao. */
export interface CardLines {
  record: { y: number; size: number } | null;
  band: { y: number; size: number } | null;
  board: { frame: { x: number; y: number; w: number; h: number; r: number }; cell: number; step: number; pad: number };
}

export function cardLines(card: Pick<BanhoCard, 'record' | 'band'>): CardLines {
  if (card.record && card.band) return CARD_LAYOUT_BOTH;
  return {
    record: card.record ? CARD_LAYOUT.record : null,
    band: card.band ? CARD_LAYOUT.record : null,
    board: CARD_LAYOUT.board,
  };
}

/** A faixa escrita: "Melhor que 72% dos jogadores". */
export function bandText(band: number): string {
  return `Melhor que ${band}% dos jogadores`;
}

/** Uma capivara do cartao: o tom (nome da figura) e o que ela leva na cabeca (`amigo_sapo`, `acess_chapeu`...). */
export interface CardCell {
  tone: (typeof TONE_NAMES)[number];
  worn: string | null;
}

/** O que vai no cartao, ja escrito. */
export interface BanhoCard {
  day: string;
  /** "23 de novembro". */
  date: string;
  /** Os pontos como o jogo escreve: "3.490". */
  score: string;
  /** Os pontos deste Banho sao o melhor Banho do jogador: o cartao diz "Seu melhor Banho!". */
  record: boolean;
  /** "Melhor que 72% dos jogadores", quando o servidor ja deu a faixa; null sem ela. */
  band: string | null;
  /** "N dias seguidos", a partir de 2; null com 1 so. */
  streak: string | null;
  /** O tabuleiro do fim da partida, linha a linha; null e agua vazia. */
  board: (CardCell | null)[][];
  fileName: string;
  /** O texto que vai junto da imagem. */
  shareText: string;
}

const fmt = (n: number) => Math.round(n).toLocaleString('pt-BR');

/**
 * O que a capivara de uma casa leva na cabeca, pela mesma regra de `CapyTile.wornName`: amigo vence laranjinha, e
 * laranjinha vence acessorio. O acessorio vem do bando do jogador (a vaga `visual` da casa).
 */
export function cardCell(cell: NonNullable<Cell>, bando: readonly Accessory[]): CardCell {
  const friend = friendByNumber(cell.friend);
  const accessory = accessoryFor(bando, cell.visual);
  const worn = friend ? `amigo_${friend}` : cell.orange ? 'acess_laranjinha' : accessory ? `acess_${accessory}` : null;
  return { tone: TONE_NAMES[cell.tone] ?? TONE_NAMES[0], worn };
}

/** Separa o nome de uma figura da cabeca na pasta (amigos ou acessorios) e no nome do bicho ou do acessorio. */
export function figureName(worn: string): { kind: 'amigo' | 'acess'; name: string } {
  const [kind, ...rest] = worn.split('_');
  return { kind: kind === 'amigo' ? 'amigo' : 'acess', name: rest.join('_') };
}

/**
 * O cartao do ultimo Banho terminado. O tabuleiro sai de `replay(semente, jogadas, 'banho')`: se o guardado nao se
 * refaz (semente de outro dia, jogada impossivel, pontos que nao conferem, partida que nao acabou), nao ha cartao.
 */
export function banhoCard(state: BanhoState, bando: readonly Accessory[]): BanhoCard | null {
  const last = state.last;
  const game = last ? verifyBanho(last) : null;
  if (!last || !game) return null;
  const score = fmt(last.score);
  const board: (CardCell | null)[][] = [];
  for (let r = 0; r < SIZE; r++) board.push(game.board[r].map((cell) => (cell ? cardCell(cell, bando) : null)));
  return {
    day: last.day,
    date: longDay(last.day),
    score,
    record: last.score > 0 && last.score >= state.best,
    band: isBand(state.band) ? bandText(state.band) : null,
    streak: state.streak >= 2 ? `${fmt(state.streak)} dias seguidos` : null,
    board,
    fileName: `capivara-blocos-banho-${last.day}.png`,
    shareText: `Banho do Dia ${shortDay(last.day)}: ${score} pontos · Capivara Blocos`,
  };
}
