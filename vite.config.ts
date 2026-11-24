import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// SINGLE=1 gera um unico index.html com tudo embutido (para publicar como pagina unica).
// No modo publicado (npm run build:publicado), servidor/publico/ vai junto: o _headers dos assets do Worker.
export default defineConfig(({ mode }) => ({
  base: './',
  publicDir: mode === 'publicado' ? 'servidor/publico' : false,
  plugins: process.env.SINGLE ? [viteSingleFile()] : [],
  build: { assetsInlineLimit: process.env.SINGLE ? 100_000_000 : 4096 },
  test: { include: ['tests/**/*.test.ts'] },
}));
