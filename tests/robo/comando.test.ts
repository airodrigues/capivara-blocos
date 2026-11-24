import { describe, expect, test } from 'vitest';

// o projeto nao tem os tipos do Node (o tsconfig e do navegador): o modulo vem por um nome em variavel, sem tipo
const childProcess: string = 'node:child_process';
const { spawnSync } = await import(childProcess);
const node: string = (globalThis as unknown as { process: { execPath: string } }).process.execPath;

/** Roda o `npm run robo` de verdade (o Node com o gancho), bem pequeno: pega import quebrado ou sintaxe que o Node nao le. */
function robo(...args: string[]): { status: number; stdout: string; stderr: string } {
  return spawnSync(node, ['--import', './ferramentas/ts-gancho.mjs', 'ferramentas/robo.ts', ...args], { encoding: 'utf8', timeout: 60_000 });
}

describe('o comando npm run robo', () => {
  test('roda inteiro e imprime as tabelas e a semana', () => {
    const r = robo('--partidas', '2', '--testadores', '1', '--por-dia', '1');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Robo meio-termo');
    expect(r.stdout).toContain('as tres juntas (o jogo)');
    expect(r.stdout).toContain('Semana de um testador');
    expect(r.stdout).toContain('Levou');
  });

  test('argumento errado sai com erro, sem rodar', () => {
    const r = robo('--partidas', 'abc');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('--partidas');
    expect(r.stdout).toBe('');
  });
});
