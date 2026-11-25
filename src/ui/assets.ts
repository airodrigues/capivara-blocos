import { ImageSource, Texture } from 'pixi.js';
import type { SceneId } from './cenarios';

const urls = import.meta.glob('../assets/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** Figuras da capivara, uma pasta por lado em pixels (geradas por ferramentas/exportar_figuras.py). */
const capyUrls = import.meta.glob('../assets/capivara/*/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** Acessorios (laranjinha e os 7 do bando), nos mesmos lados e na mesma caixa da capivara: e so sobrepor. */
const accessoryUrls = import.meta.glob('../assets/acessorios/*/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** Os 12 amigos, tambem nos mesmos lados e na mesma caixa da capivara. */
const friendUrls = import.meta.glob('../assets/amigos/*/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** Os icones de vinil do ChatGPT (botoes, laranjinha dos precos), 128 px (ver ferramentas/exportar_icones.py). */
const iconUrls = import.meta.glob('../assets/icones/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** A taca T (arte do Gemini) para a tela do ranking, que e HTML. */
export const TACA_URL = iconUrls['../assets/icones/icone_taca.png'];
/** O logo do ChatGPT (tela de carregamento e painel de configuracoes). */
export const LOGO_URL = Object.values(import.meta.glob('../assets/logo/logo.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>)[0];

/** Os cenarios do banho (fundo de 1170x2532) e as miniaturas da loja (ver ferramentas/exportar_cenarios.py). */
const sceneUrls = import.meta.glob('../assets/cenarios/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** O endereco da imagem de fundo do cenario. */
export function sceneImageUrl(id: SceneId): string {
  return sceneUrls[`../assets/cenarios/cenario_${id}.webp`];
}

/** O endereco da miniatura do cenario, para o cartao da loja. */
export function sceneThumbUrl(id: SceneId): string {
  return sceneUrls[`../assets/cenarios/mini_${id}.webp`];
}

export type Textures = Record<string, Texture>;

/** Lados em que a capivara foi exportada: a celula de 44 pontos em 1x, 2x, 3x e 4x. */
export const CAPY_SIZES = [44, 88, 132, 176];

/**
 * O menor lado exportado que cobre a celula na tela, em pixels reais (pontos x escala da tela x densidade).
 * Assim a figura nunca e ampliada e a reducao que sobra para o Pixi fica abaixo de 2x.
 */
export function capySizeFor(cellPixels: number): number {
  return CAPY_SIZES.find((size) => size >= cellPixels - 0.5) ?? CAPY_SIZES[CAPY_SIZES.length - 1];
}

/**
 * Usa <img> direto para funcionar tambem com imagens embutidas na pagina. Com `mipmaps`, a textura ganha mipmaps:
 * os icones de 128 px aparecem com 14 a 24 pontos e sem mipmap serrilhariam na reducao.
 */
async function load(entries: [string, string][], mipmaps = false): Promise<Textures> {
  const out: Textures = {};
  await Promise.all(
    entries.map(async ([path, url]) => {
      const name = path.split('/').pop()!.replace(/\.(png|webp)$/, '');
      const img = new Image();
      img.src = url;
      await img.decode();
      out[name] = mipmaps ? new Texture({ source: new ImageSource({ resource: img, autoGenerateMipmaps: true }) }) : Texture.from(img);
    }),
  );
  return out;
}

/** Carrega a celula de agua, a linha d'agua, os icones (`icone_{nome}`) e o logo (`logo`). */
export async function loadTextures(): Promise<Textures> {
  const [base, icons, logo] = await Promise.all([
    load(Object.entries(urls)),
    load(Object.entries(iconUrls), true),
    load([['logo.webp', LOGO_URL]], true),
  ]);
  return { ...base, ...icons, ...logo };
}

const capyCache = new Map<number, Promise<Textures>>();

/**
 * Carrega as 16 figuras da capivara (`capi_{pose}_{tom}`), os 8 acessorios (`acess_{nome}`) e os 12 amigos
 * (`amigo_{nome}`) no lado pedido.
 * Vem juntos para a capivara e o que ela leva na cabeca terem sempre o mesmo lado. Cada lado e carregado uma vez so.
 */
export function loadCapyTextures(size: number): Promise<Textures> {
  let set = capyCache.get(size);
  if (!set) {
    const entries = [...Object.entries(capyUrls), ...Object.entries(accessoryUrls), ...Object.entries(friendUrls)];
    set = load(entries.filter(([path]) => ['capivara', 'acessorios', 'amigos'].some((folder) => path.includes(`/${folder}/${size}/`))));
    capyCache.set(size, set);
  }
  return set;
}

/**
 * Enderecos das figuras para as telas do album e da loja, que sao HTML e usam <img>: a celula de agua, a linha
 * d'agua, a capivara parada de um tom e a figura de um amigo ou de um acessorio, no lado pedido (um dos `CAPY_SIZES`).
 */
export function albumFigureUrls(size: number, tone: string): { water: string; line: string; capy: string; friend: (name: string) => string; accessory: (name: string) => string } {
  return {
    water: urls['../assets/agua_celula.png'],
    line: urls['../assets/agua_linha.png'],
    capy: capyUrls[`../assets/capivara/${size}/capi_parada_${tone}.png`],
    friend: (name) => friendUrls[`../assets/amigos/${size}/amigo_${name}.png`],
    accessory: (name) => accessoryUrls[`../assets/acessorios/${size}/acess_${name}.png`],
  };
}

/** As poses da festa do 1o lugar (A, B, C), na mesma tela e com o mesmo ponto de apoio (ver ferramentas/exportar_festa.py). */
const festaUrls = import.meta.glob('../assets/festa/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export { default as FESTA_MEDIDAS } from '../assets/festa/festa.json';
let festaCache: Promise<Textures> | null = null;

/** Carrega `festa_a`, `festa_b` e `festa_c` uma vez so (a festa e rara: nao pesa no carregamento do jogo). */
export function loadFestaTextures(): Promise<Textures> {
  if (!festaCache) {
    festaCache = load(Object.entries(festaUrls));
    festaCache.catch(() => (festaCache = null));
  }
  return festaCache;
}
