import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// SINGLE=1 gera um unico index.html com tudo embutido (para publicar como pagina unica).
export default defineConfig({
  base: './',
  plugins: process.env.SINGLE ? [viteSingleFile()] : [],
  build: { assetsInlineLimit: process.env.SINGLE ? 100_000_000 : 4096 },
  test: { include: ['tests/**/*.test.ts'] },
});
