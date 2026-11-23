import { Texture } from 'pixi.js';

const urls = import.meta.glob('../assets/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** Figuras da capivara, uma pasta por lado em pixels (geradas por ferramentas/exportar_figuras.py). */
const capyUrls = import.meta.glob('../assets/capivara/*/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** Acessorios (laranjinha e os 7 do bando), nos mesmos lados e na mesma caixa da capivara: e so sobrepor. */
const accessoryUrls = import.meta.glob('../assets/acessorios/*/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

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

/** Usa <img> direto para funcionar tambem com imagens embutidas na pagina. */
async function load(entries: [string, string][]): Promise<Textures> {
  const out: Textures = {};
  await Promise.all(
    entries.map(async ([path, url]) => {
      const name = path.split('/').pop()!.replace('.png', '');
      const img = new Image();
      img.src = url;
      await img.decode();
      out[name] = Texture.from(img);
    }),
  );
  return out;
}

/** Carrega a celula de agua e a linha d'agua. */
export function loadTextures(): Promise<Textures> {
  return load(Object.entries(urls));
}

const capyCache = new Map<number, Promise<Textures>>();

/**
 * Carrega as 16 figuras da capivara (`capi_{pose}_{tom}`) e os 8 acessorios (`acess_{nome}`) no lado pedido.
 * Vem juntos para a capivara e o que ela usa na cabeca terem sempre o mesmo lado. Cada lado e carregado uma vez so.
 */
export function loadCapyTextures(size: number): Promise<Textures> {
  let set = capyCache.get(size);
  if (!set) {
    const entries = [...Object.entries(capyUrls), ...Object.entries(accessoryUrls)];
    set = load(entries.filter(([path]) => path.includes(`/capivara/${size}/`) || path.includes(`/acessorios/${size}/`)));
    capyCache.set(size, set);
  }
  return set;
}
