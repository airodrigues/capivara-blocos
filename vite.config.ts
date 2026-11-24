import { defineConfig, type Plugin, type PluginOption } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { impressaoDoNucleo } from './ferramentas/nucleo';

/**
 * O jogo publicado como app instalavel (PWA): o manifesto, os icones e o sw.js vem de servidor/publico/ (o publicDir
 * deste modo); aqui entram os links no index.html e o `versao.json`, com a mesma versao que o jogo leva embutida em
 * `import.meta.env.VITE_VERSAO` (ver src/ui/versao.ts). Os outros builds nao tem nada disso.
 */
function instalavel(versao: string, nucleo: string): Plugin {
  return {
    name: 'capivara-instalavel',
    transformIndexHtml(html) {
      return html.replace(
        '<link rel="icon" href="data:," />',
        [
          '<link rel="icon" type="image/png" href="/icones/icone-192.png" />',
          '<link rel="apple-touch-icon" href="/icones/icone-apple-180.png" />',
          '<link rel="manifest" href="/manifest.webmanifest" />',
          '<meta name="theme-color" content="#2b3a42" />',
        ].join('\n    '),
      );
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'versao.json', source: JSON.stringify({ versao, nucleo }) });
    },
  };
}

// O app Android (npm run build:app, modo `app`) leva o jogo embutido em dist-app, sem manifesto, sw.js nem versao.json:
// a versao dele e a que veio da Play.
// SINGLE=1 gera um unico index.html com tudo embutido (para publicar como pagina unica).
// No modo publicado (npm run build:publicado), servidor/publico/ vai junto: o _headers dos assets do Worker, o
// manifesto, os icones e o service worker.
export default defineConfig(({ mode }) => {
  // muda a cada build: o jogo instalado compara a sua com a do servidor para saber que saiu um deploy novo
  const versao = Date.now().toString(36);
  const plugins: PluginOption[] = [];
  if (process.env.SINGLE) plugins.push(viteSingleFile());
  // o resumo do que o conferidor do servidor usa: o app instalado compara o seu com o do site (ferramentas/nucleo.ts)
  const nucleo = impressaoDoNucleo(process.cwd());
  if (mode === 'publicado') plugins.push(instalavel(versao, nucleo));
  return {
    base: './',
    publicDir: mode === 'publicado' ? 'servidor/publico' : false,
    define: { 'import.meta.env.VITE_VERSAO': JSON.stringify(versao), 'import.meta.env.VITE_NUCLEO': JSON.stringify(nucleo) },
    plugins,
    build: { assetsInlineLimit: process.env.SINGLE ? 100_000_000 : 4096 },
    test: { include: ['tests/**/*.test.ts'] },
  };
});
