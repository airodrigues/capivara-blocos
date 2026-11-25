/// <reference types="node" />
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { arquivosDoNucleo, impressaoDe, impressaoDoNucleo } from '../../ferramentas/nucleo';

const RAIZ = resolve(__dirname, '../..');

describe('impressao do nucleo (o que o conferidor do servidor usa)', () => {
  test('pega o conferidor e tudo o que ele importa, e nada da tela', () => {
    const arquivos = arquivosDoNucleo(RAIZ);
    for (const f of ['servidor/src/conferir.ts', 'src/ui/banho.ts', 'src/core/spawner.ts', 'src/core/scoring.ts', 'src/core/game.ts', 'src/core/board.ts', 'src/core/pieces.ts', 'src/core/rng.ts']) {
      expect(arquivos).toContain(f);
    }
    expect(arquivos).not.toContain('src/ui/gameView.ts');
    expect(arquivos).not.toContain('src/core/tutorial.ts');
    expect([...arquivos].sort()).toEqual(arquivos);
  });

  test('pega tambem o conferidor do Classico (ranking)', () => {
    expect(arquivosDoNucleo(RAIZ)).toContain('servidor/src/conferirClassico.ts');
  });

  test('e um hexadecimal de 12 letras e nao muda entre duas chamadas', () => {
    const a = impressaoDoNucleo(RAIZ);
    expect(a).toMatch(/^[0-9a-f]{12}$/);
    expect(impressaoDoNucleo(RAIZ)).toBe(a);
  });

  test('mudar um arquivo importado muda a impressao; quebra de linha do Windows nao muda', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'nucleo-'));
    writeFileSync(join(pasta, 'a.ts'), "import { b } from './b';\nexport const a = b;\n");
    writeFileSync(join(pasta, 'b.ts'), 'export const b = 1;\n');
    const antes = impressaoDe(pasta, 'a.ts');
    writeFileSync(join(pasta, 'b.ts'), 'export const b = 2;\n');
    const depois = impressaoDe(pasta, 'a.ts');
    expect(depois).not.toBe(antes);
    writeFileSync(join(pasta, 'b.ts'), 'export const b = 2;\r\n');
    expect(impressaoDe(pasta, 'a.ts')).toBe(depois);
  });

  test('um arquivo que ninguem importa nao entra', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'nucleo-'));
    writeFileSync(join(pasta, 'a.ts'), "import type { T } from './t';\nexport const a: T = 1;\n");
    writeFileSync(join(pasta, 't.ts'), 'export type T = number;\n');
    writeFileSync(join(pasta, 'solto.ts'), 'export const x = 1;\n');
    const antes = impressaoDe(pasta, 'a.ts');
    writeFileSync(join(pasta, 'solto.ts'), 'export const x = 2;\n');
    expect(impressaoDe(pasta, 'a.ts')).toBe(antes);
  });
});
