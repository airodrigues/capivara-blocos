/** As opcoes do `npm run robo` e as versoes do gerador que ele compara. */
import { DEFAULT_SPAWN_RULES, PLAN_SPAWN_RULES, type SpawnRules } from '../core/spawner';

/**
 * A chance de o robo meio-termo fazer uma jogada sorteada. Ajustada uma vez, no gerador de hoje, para a mediana
 * ficar perto de 50 jogadas por partida (deu 52 nas regras do plano, cerca de 2,5 min a 3 s por jogada): "o jogo acaba rapido, poucos minutos no
 * maximo", disse o dono. Fica fixa entre as versoes, para a comparacao valer.
 */
export const P_MEIO_TERMO = 0.1;

export interface Argumentos {
  /** Partidas por robo e por versao. */
  partidas: number;
  /** Segundos por jogada, para estimar a duracao. */
  segundos: number;
  /** Partidas do Classico por dia na semana do testador. */
  porDia: number;
  /** Quantos testadores simular na semana. */
  testadores: number;
  /** A chance de erro do meio-termo. */
  p: number;
}

/**
 * As versoes comparadas: as regras do plano, cada mudanca sozinha sobre elas, e as tres juntas, que sao as do jogo
 * desde 2026-11-24 (`DEFAULT_SPAWN_RULES`). A semana do testador usa as do jogo.
 */
export const VERSOES: { nome: string; regras: SpawnRules }[] = [
  { nome: 'plano (10, 60%, 25%)', regras: PLAN_SPAWN_RULES },
  { nome: 'garantia ate a bandeja 20', regras: { ...PLAN_SPAWN_RULES, guaranteedTrays: 20 } },
  { nome: 'pequenas a partir de 50%', regras: { ...PLAN_SPAWN_RULES, crowdedOccupancy: 0.5 } },
  { nome: 'fecha fileira em 40%', regras: { ...PLAN_SPAWN_RULES, lineCompleterChance: 0.4 } },
  { nome: 'as tres juntas (o jogo)', regras: DEFAULT_SPAWN_RULES },
];

type Regra = { chave: keyof Argumentos; inteiro: boolean; min: number; max: number; minAberto?: boolean };
const OPCOES: Record<string, Regra> = {
  '--partidas': { chave: 'partidas', inteiro: true, min: 1, max: 1_000_000 },
  '--segundos': { chave: 'segundos', inteiro: false, min: 0, max: 600, minAberto: true },
  '--por-dia': { chave: 'porDia', inteiro: true, min: 1, max: 100 },
  '--testadores': { chave: 'testadores', inteiro: true, min: 1, max: 100_000 },
  '--p': { chave: 'p', inteiro: false, min: 0, max: 1 },
};

export function lerArgumentos(args: string[]): Argumentos | { erro: string } {
  const out: Argumentos = { partidas: 2000, segundos: 3, porDia: 4, testadores: 100, p: P_MEIO_TERMO };
  for (let i = 0; i < args.length; i++) {
    const nome = args[i];
    const regra = OPCOES[nome];
    if (!regra) return { erro: `Opcao desconhecida: ${nome}. Use ${Object.keys(OPCOES).join(', ')}.` };
    const texto = args[++i];
    const valor = Number(texto);
    const abaixo = regra.minAberto ? valor <= regra.min : valor < regra.min;
    if (texto === undefined || texto.trim() === '' || !Number.isFinite(valor) || (regra.inteiro && !Number.isInteger(valor)) || abaixo || valor > regra.max) {
      const tipo = regra.inteiro ? 'um inteiro' : 'um numero';
      const de = regra.minAberto ? `maior que ${regra.min}` : `de ${regra.min}`;
      return { erro: `${nome} pede ${tipo} ${de} ate ${regra.max} (veio "${texto ?? ''}").` };
    }
    out[regra.chave] = valor;
  }
  return out;
}
