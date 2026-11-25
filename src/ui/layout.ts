/** Posicoes da tela em pontos, na tela-base de 390x844 (ver anexo do plano). */
export const W = 390;
export const H = 844;
export const CELL = 44;
export const STEP = 46;
export const GRID_X = 12;
export const GRID_Y = 250;
export const GRID_SIZE = 366;
export const BOARD_FRAME = { x: 4, y: 242, w: 382, h: 382, r: 16 };
export const TRAY = { x: 12, y: 650, w: 366, h: 140 };
export const TRAY_CENTERS: [number, number][] = [
  [73, 720],
  [195, 720],
  [317, 720],
];
export const TRAY_SCALE = 0.6;
/** A peca arrastada fica esta distancia acima do dedo. */
export const DRAG_LIFT = 60;
/** Placar e recorde no meio do espaco entre os botoes do topo (ate y 88) e as pedras do cenario (~195), a pedido do dono. */
export const SCORE_POS = { x: 195, y: 130 };
export const RECORD_POS = { x: 195, y: 166 };
export const ORANGE_COUNTER = { x: 302, y: 56, w: 76, h: 32 };
/** Botao de configuracoes: abre o painel com as chaves de som e o recomecar partida. */
export const SETTINGS_BUTTON = { x: 12, y: 56, w: 32, h: 32 };
export const HELP_BUTTON = { x: 52, y: 56, w: 32, h: 32 };
/** Botao do album de amigos; so aparece depois da primeira partida ou do primeiro amigo coletado. */
export const ALBUM_BUTTON = { x: 92, y: 56, w: 32, h: 32 };
/** Botao da loja ("Meu bando"); so aparece depois da primeira partida. */
export const SHOP_BUTTON = { x: 132, y: 56, w: 32, h: 32 };
/** Botao das missoes diarias; aparece junto com a loja, depois da primeira partida. */
export const MISSION_BUTTON = { x: 172, y: 56, w: 32, h: 32 };
/** Botao do Banho do Dia; aparece junto com a loja, depois da primeira partida. */
export const BANHO_BUTTON = { x: 212, y: 56, w: 32, h: 32 };
/** Botao do ranking do Classico (a taca); aparece junto com a loja, e so com servidor (`VITE_SERVIDOR`). */
export const RANKING_BUTTON = { x: 252, y: 56, w: 32, h: 32 };
/**
 * Botoes das ajudas: duas pilulas lado a lado na faixa embaixo da bandeja, alinhadas com ela; so aparecem depois da
 * primeira partida. A esquerda a "troca de bandeja", a direita a "chuveirada".
 */
export const SWAP_BUTTON = { x: 12, y: 797, w: 177, h: 38 };
export const SHOWER_BUTTON = { x: 201, y: 797, w: 177, h: 38 };
export const CAPTION_POS = { x: 195, y: 208 };

/** Topo da cabeca da capivara, em fracao da celula (de arte/capivara/capivara_medidas.json). Apoio dos acessorios. */
export const HEAD_ANCHOR = { x: 0.4701, y: 0.2982 };
/** Centro da laranjinha sobre a cabeca, em pontos dentro da celula (`centro_fracao` em arte/acessorios/acessorios_medidas.json). */
export const ORANGE_CENTER = { x: 0.4792 * CELL, y: 0.1797 * CELL };

export const TONE_NAMES = ['areia', 'caramelo', 'canela', 'castanho'] as const;
export type Pose = 'parada' | 'relax' | 'susto' | 'dormindo';

export const COLORS = {
  page: 0x2b3a42,
  background: 0xf4e7d3,
  stone: 0x8a8f98,
  tray: 0xe6d5b8,
  ink: 0x4a2f1b,
  inkSoft: 0x8c6a4c,
  white: 0xffffff,
  orange: 0xf2a03d,
};

export function cellX(col: number): number {
  return GRID_X + STEP * col;
}
export function cellY(row: number): number {
  return GRID_Y + STEP * row;
}
