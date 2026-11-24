// Deixa o Node rodar o nucleo direto do TypeScript (`node --import ./ferramentas/ts-gancho.mjs arquivo.ts`).
// O Node ja tira os tipos sozinho, mas o codigo do jogo importa sem extensao ('./board'), como o Vite aceita.
// Este gancho so completa o `.ts` de um caminho relativo sem extensao nenhuma, pedido de dentro de um arquivo `.ts`.
// Pacotes do node_modules e caminhos com extensao seguem o caminho normal.
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    const relativo = specifier.startsWith('./') || specifier.startsWith('../');
    const semExtensao = !/\.[A-Za-z0-9]+$/.test(specifier.split('/').pop() ?? '');
    if (relativo && semExtensao && context.parentURL?.endsWith('.ts')) return nextResolve(`${specifier}.ts`, context);
    return nextResolve(specifier, context);
  },
});
