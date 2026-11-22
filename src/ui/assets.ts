import { Texture } from 'pixi.js';

const urls = import.meta.glob('../assets/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export type Textures = Record<string, Texture>;

/** Carrega cada PNG como textura. Usa <img> direto para funcionar tambem com imagens embutidas na pagina. */
export async function loadTextures(): Promise<Textures> {
  const out: Textures = {};
  await Promise.all(
    Object.entries(urls).map(async ([path, url]) => {
      const name = path.split('/').pop()!.replace('.png', '');
      const img = new Image();
      img.src = url;
      await img.decode();
      out[name] = Texture.from(img);
    }),
  );
  return out;
}
