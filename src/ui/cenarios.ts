/**
 * Os cenarios do banho: o lugar onde o banho acontece, visto de cima, como fundo da tela inteira (ver
 * docs/superpowers/specs/2026-11-24-cenarios-design.md). O banho de pedra vem com o jogo; a lagoa e o ofuro sao
 * comprados com laranjinhas na loja "Meu bando". Sem DOM: o desenho esta no GameView e a escolha em lojaScreen.ts.
 * A lista fica em dados: um cenario novo (as fases, no futuro) e uma linha em cada tabela.
 */

import type { ParticleKind, ParticleOptions } from './particles';

export type SceneId ='pedra' | 'lagoa' | 'ofuro';

/** A ordem da vitrine. */
export const SCENES: readonly SceneId[] = ['pedra', 'lagoa', 'ofuro'];

/** Quanto custa cada cenario; o de preco zero vem com o jogo. */
export const SCENE_PRICES: Record<SceneId, number> = { pedra: 0, lagoa: 1200, ofuro: 1200 };

/** O nome de cada cenario na tela. */
export const SCENE_TITLES: Record<SceneId, string> = {
  pedra: 'Banho de pedra',
  lagoa: 'Lagoa do Pantanal',
  ofuro: 'Ofurô de quintal',
};

/** Os cenarios que todo jogador tem, sem comprar. */
export const FREE_SCENES: SceneId[] = SCENES.filter((id) => SCENE_PRICES[id] === 0);

/** As cores que o jogo desenha por cima de cada cenario: a moldura do tabuleiro e o painel da bandeja. */
export interface SceneLook {
  frame: number;
  tray: number;
  trayAlpha: number;
}

/** Moldura com a cor medida na borda do banho de cada imagem; bandeja creme semitransparente. */
export const SCENE_LOOKS: Record<SceneId, SceneLook> = {
  pedra: { frame: 0x796850, tray: 0xfff8ee, trayAlpha: 0.55 },
  lagoa: { frame: 0xb59466, tray: 0xfff8ee, trayAlpha: 0.55 },
  ofuro: { frame: 0x8a5f3a, tray: 0xfff8ee, trayAlpha: 0.55 },
};

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Onde o efeito leve nunca passa: a moldura do tabuleiro (BOARD_FRAME) e o topo do meio, com a pontuacao, o recorde e o
 * combo (que aparece em y 174). O efeito fica nos cantos de cima, entre os botoes e o tabuleiro.
 */
export const FX_KEEP_OUT: readonly Rect[] = [
  { x: 4, y: 242, w: 382, h: 382 },
  { x: 90, y: 80, w: 210, h: 115 },
];

/** Intervalo entre uma particula do efeito e a seguinte, em milissegundos. */
export const SCENE_FX_EVERY: [number, number] = [1000, 2000];

/** Um lugar de onde a particula nasce, com a deriva para o lado (sempre para fora, longe da pontuacao). */
interface FxSource {
  area: Rect;
  vx: [number, number];
}

interface SceneFx {
  kind: ParticleKind;
  sources: FxSource[];
  vy: [number, number];
  life: [number, number];
  scale: [number, number];
  alpha: number;
  fadeFrom: number;
}

/** Vapor subindo devagar da borda do banho (e da bica, na pedra); na lagoa, ondinha no canto de agua do topo. */
const STEAM = { kind: 'puff' as const, vy: [-12, -8] as [number, number], life: [3000, 4000] as [number, number], scale: [0.6, 1.6] as [number, number], alpha: 0.65, fadeFrom: 0.3 };
const SCENE_FX: Record<SceneId, SceneFx> = {
  pedra: {
    ...STEAM,
    sources: [
      { area: { x: 30, y: 196, w: 40, h: 22 }, vx: [-3, 0] },
      { area: { x: 26, y: 214, w: 36, h: 14 }, vx: [-3, 0] },
      { area: { x: 322, y: 214, w: 42, h: 14 }, vx: [0, 3] },
    ],
  },
  ofuro: {
    ...STEAM,
    sources: [
      { area: { x: 26, y: 212, w: 36, h: 16 }, vx: [-3, 0] },
      { area: { x: 322, y: 212, w: 42, h: 16 }, vx: [0, 3] },
    ],
  },
  lagoa: {
    kind: 'ring',
    sources: [{ area: { x: 305, y: 205, w: 30, h: 10 }, vx: [0, 0] }],
    vy: [0, 0],
    life: [1800, 1800],
    scale: [0.25, 0.6],
    alpha: 0.5,
    fadeFrom: 0.4,
  },
};

const between = (rand: () => number, [a, b]: [number, number]) => a + (b - a) * rand();

/** Sorteia a proxima particula do efeito leve do cenario. */
export function sceneParticle(id: SceneId, rand: () => number): { kind: ParticleKind; options: ParticleOptions } {
  const fx = SCENE_FX[id];
  const src = fx.sources[Math.min(fx.sources.length - 1, Math.floor(rand() * fx.sources.length))];
  return {
    kind: fx.kind,
    options: {
      x: src.area.x + src.area.w * rand(),
      y: src.area.y + src.area.h * rand(),
      vx: between(rand, src.vx),
      vy: between(rand, fx.vy),
      gravity: 0,
      life: between(rand, fx.life),
      scale: fx.scale,
      alpha: fx.alpha,
      fadeFrom: fx.fadeFrom,
    },
  };
}

const isScene =(value: unknown): value is SceneId => (SCENES as readonly unknown[]).includes(value);

/** Poe a lista na ordem da vitrine, sem repetidos. */
const inShopOrder = (items: readonly SceneId[]): SceneId[] => SCENES.filter((id) => items.includes(id));

/** Le os cenarios que o jogador tem. Os de graca estao sempre na lista; texto estragado vale so eles. */
export function parseOwnedScenes(text: string | null): SceneId[] {
  let saved: SceneId[] = [];
  if (text !== null) {
    try {
      const list: unknown = JSON.parse(text);
      if (Array.isArray(list)) saved = list.filter(isScene);
    } catch {
      /* texto estragado: so os de graca */
    }
  }
  return inShopOrder([...FREE_SCENES, ...saved]);
}

/** Le o cenario em uso: o guardado, se o jogador o tem; senao o banho de pedra. */
export function parseActiveScene(text: string | null, owned: readonly SceneId[]): SceneId {
  return isScene(text) && owned.includes(text) ? text : 'pedra';
}

/** Quantas laranjinhas faltam na carteira para comprar o cenario; zero quando ja da. */
export function missingForScene(wallet: number, id: SceneId): number {
  return Math.max(0, SCENE_PRICES[id] - wallet);
}

/** Compra um cenario. So sai se o jogador ainda nao o tem e a carteira cobre o preco; senao nada muda. */
export function buyScene(wallet: number, owned: readonly SceneId[], id: SceneId): { bought: boolean; wallet: number; owned: SceneId[] } {
  if (owned.includes(id) || missingForScene(wallet, id) > 0) return { bought: false, wallet, owned: owned.slice() };
  return { bought: true, wallet: wallet - SCENE_PRICES[id], owned: inShopOrder([...owned, id]) };
}

/** Escolhe o cenario em uso; o que o jogador nao tem nao entra e fica o de antes. */
export function chooseScene(owned: readonly SceneId[], current: SceneId, id: SceneId): SceneId {
  return owned.includes(id) ? id : current;
}
