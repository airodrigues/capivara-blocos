/// <reference types="node" />
/**
 * A impressao do nucleo: um resumo dos arquivos de que os conferidores do servidor dependem (o do Banho,
 * servidor/src/conferir.ts, e o do Classico no ranking, servidor/src/conferirClassico.ts, com tudo o que eles
 * importam, direta ou indiretamente). O build a embute no jogo
 * (`import.meta.env.VITE_NUCLEO`) e no `versao.json` do site. O app instalado compara a sua com a do site antes de
 * mandar um Banho: se forem diferentes, o servidor ja refaz as partidas com outras regras e recusaria o Banho
 * (ver src/ui/nucleo.ts). A lista sai do proprio grafo de imports, entao ninguem precisa lembrar de atualiza-la.
 * Pegar arquivos a mais so faz o app pedir atualizacao sem precisar; pegar a menos deixaria um Banho ser recusado.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

/** As entradas dos conferidores, relativas a raiz do projeto. */
export const CONFERIDORES = ['servidor/src/conferir.ts', 'servidor/src/conferirClassico.ts'];

/** Os imports relativos de um codigo TypeScript: `from './x'`, `import './x'` e `export ... from './x'`. */
function importsRelativos(codigo: string): string[] {
  const achados: string[] = [];
  for (const m of codigo.matchAll(/(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g)) achados.push(m[1]);
  return achados;
}

/** O arquivo de um import relativo (`./x` vira `x.ts`, ou `x/index.ts`), relativo a raiz, com barras `/`. */
function resolver(raiz: string, de: string, alvo: string): string {
  const base = posix.normalize(posix.join(posix.dirname(de), alvo));
  for (const tentativa of [base, `${base}.ts`, `${base}/index.ts`]) {
    if (/\.ts$/.test(tentativa) && existsSync(join(raiz, tentativa))) return tentativa;
  }
  throw new Error(`impressao do nucleo: nao achei ${alvo} importado por ${de}`);
}

/** O fecho dos imports relativos de `entrada` (ela inclusa), em ordem alfabetica. */
export function fechoDeImports(raiz: string, entrada: string): string[] {
  const vistos = new Set<string>();
  const fila = [entrada];
  while (fila.length > 0) {
    const atual = fila.pop()!;
    if (vistos.has(atual)) continue;
    vistos.add(atual);
    const codigo = readFileSync(join(raiz, atual), 'utf8');
    for (const alvo of importsRelativos(codigo)) fila.push(resolver(raiz, atual, alvo));
  }
  return [...vistos].sort();
}

/** O resumo (12 hexadecimais do SHA-256) dos arquivos, na ordem dada: caminho e conteudo, com CRLF virando LF. */
function resumo(raiz: string, arquivos: string[]): string {
  const hash = createHash('sha256');
  for (const arquivo of arquivos) {
    hash.update(`${arquivo}\n`);
    hash.update(readFileSync(join(raiz, arquivo), 'utf8').replace(/\r\n/g, '\n'));
    hash.update('\n\0\n');
  }
  return hash.digest('hex').slice(0, 12);
}

/** A impressao de `entrada` e do que ela importa. */
export function impressaoDe(raiz: string, entrada: string): string {
  return resumo(raiz, fechoDeImports(raiz, entrada));
}

/** Os arquivos que os conferidores do servidor usam: a uniao dos fechos, em ordem alfabetica. */
export function arquivosDoNucleo(raiz: string): string[] {
  return [...new Set(CONFERIDORES.flatMap((c) => fechoDeImports(raiz, c)))].sort();
}

/** A impressao do nucleo do projeto em `raiz`. */
export function impressaoDoNucleo(raiz: string): string {
  return resumo(raiz, arquivosDoNucleo(raiz));
}

