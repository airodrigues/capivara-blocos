import { describe, expect, test } from 'vitest';
import { DEFAULT_SPAWN_RULES, PLAN_SPAWN_RULES } from '../../src/core/spawner';
import { P_MEIO_TERMO, VERSOES, lerArgumentos } from '../../src/robo/argumentos';

describe('argumentos do npm run robo', () => {
  test('sem nada, os padroes', () => {
    expect(lerArgumentos([])).toEqual({ partidas: 2000, segundos: 3, porDia: 4, testadores: 100, p: P_MEIO_TERMO });
  });

  test('cada opcao troca o seu valor', () => {
    expect(lerArgumentos(['--partidas', '500', '--segundos', '4.5', '--por-dia', '6', '--testadores', '50', '--p', '0.2'])).toEqual({
      partidas: 500,
      segundos: 4.5,
      porDia: 6,
      testadores: 50,
      p: 0.2,
    });
  });

  test('numero que nao serve da erro', () => {
    expect(lerArgumentos(['--partidas', 'abc'])).toEqual({ erro: expect.stringContaining('--partidas') });
    expect(lerArgumentos(['--partidas', '0'])).toEqual({ erro: expect.stringContaining('--partidas') });
    expect(lerArgumentos(['--partidas', '2.5'])).toEqual({ erro: expect.stringContaining('--partidas') });
    expect(lerArgumentos(['--partidas'])).toEqual({ erro: expect.stringContaining('--partidas') });
    expect(lerArgumentos(['--p', '1.5'])).toEqual({ erro: expect.stringContaining('--p') });
    expect(lerArgumentos(['--segundos', '-1'])).toEqual({ erro: expect.stringContaining('--segundos') });
  });

  test('opcao desconhecida da erro', () => {
    expect(lerArgumentos(['--rapido'])).toEqual({ erro: expect.stringContaining('--rapido') });
  });

  test('as cinco versoes do gerador: a do plano, cada mudanca sozinha e a do jogo', () => {
    expect(VERSOES.map((v) => v.nome)).toHaveLength(5);
    expect(PLAN_SPAWN_RULES).toEqual({ guaranteedTrays: 10, crowdedOccupancy: 0.6, smallPieceWeight: 2, lineCompleterChance: 0.25 });
    expect(VERSOES[0].regras).toEqual(PLAN_SPAWN_RULES);
    expect(VERSOES[1].regras).toEqual({ ...PLAN_SPAWN_RULES, guaranteedTrays: 20 });
    expect(VERSOES[2].regras).toEqual({ ...PLAN_SPAWN_RULES, crowdedOccupancy: 0.5 });
    expect(VERSOES[3].regras).toEqual({ ...PLAN_SPAWN_RULES, lineCompleterChance: 0.4 });
    expect(VERSOES[4].regras).toEqual(DEFAULT_SPAWN_RULES);
    expect(DEFAULT_SPAWN_RULES).toEqual({ ...PLAN_SPAWN_RULES, guaranteedTrays: 20, crowdedOccupancy: 0.5, lineCompleterChance: 0.4 });
  });
});
