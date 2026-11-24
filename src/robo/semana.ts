/**
 * A semana de um testador: em cada dia, algumas partidas do Classico e o Banho do Dia, jogados pelo mesmo robo, com
 * as missoes de verdade contadas nas jogadas e um album que comeca vazio. Os robos nao gastam laranjinhas: a conta e
 * so do que entra, para ver em que dia o testador junta o preco de cada coisa da loja.
 */
import { REPEAT_ORANGES } from '../ui/album';
import { BANHO_REWARD, banhoSeed } from '../ui/banho';
import { MISSION_REWARD, advanceMissions, freshMissions } from '../ui/missoes';
import { jogarPartida, percentil, type OpcoesDaPartida, type Partida } from './rodada';
import type { Robo } from './robos';

/** O que o amigo repetido rende: o mesmo valor do jogo. */
export const AMIGO_REPETIDO = REPEAT_ORANGES;
/** Um acessorio comum, um raro e a loja toda (2 comuns e 2 raros). */
export const MARCOS = [150, 400, 1100];

export interface Semana {
  /** As laranjinhas que entraram em cada dia. */
  porDia: number[];
  /** O dia (a partir de 1) em que a carteira chegou a cada valor de `MARCOS`, ou null se nao chegou. */
  diaDoMarco: (number | null)[];
  /** O total da semana, por fonte. */
  fontes: Fontes;
}

export interface Fontes {
  tabuleiro: number;
  banho: number;
  missoes: number;
  amigos: number;
}

const semFontes = (): Fontes => ({ tabuleiro: 0, banho: 0, missoes: 0, amigos: 0 });

export interface OpcoesDaSemana {
  dias: number;
  /** Partidas do Classico por dia. */
  porDia: number;
  /** O primeiro dia, no formato AAAA-MM-DD (as missoes e o Banho saem da data). */
  inicio: string;
  /** Quem joga cada partida. So os testes trocam. */
  jogar?: (seed: number, robo: Robo, opcoes?: OpcoesDaPartida) => Partida;
}

/** O dia seguinte, no formato AAAA-MM-DD, pela conta do calendario. */
export function diaSeguinte(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

export function simularSemana(testador: number, robo: Robo, opcoes: OpcoesDaSemana): Semana {
  const jogar = opcoes.jogar ?? jogarPartida;
  const album = new Set<number>();
  const porDia: number[] = [];
  const diaDoMarco: (number | null)[] = MARCOS.map(() => null);
  const fontes = semFontes();
  let carteira = 0;
  let day = opcoes.inicio;

  for (let d = 0; d < opcoes.dias; d++) {
    let missoes = freshMissions(day);
    let ganho = 0;
    const somar = (fonte: keyof Fontes, valor: number) => {
      fontes[fonte] += valor;
      ganho += valor;
    };
    const aoJogar: OpcoesDaPartida['aoJogar'] = (result) => {
      const next = advanceMissions(missoes, result);
      missoes = next.state;
      somar('missoes', next.completed.length * MISSION_REWARD);
    };
    const contar = (p: Partida) => {
      somar('tabuleiro', p.laranjas);
      for (const friend of p.amigos) {
        if (album.has(friend)) somar('amigos', AMIGO_REPETIDO);
        else album.add(friend);
      }
    };
    // cada partida tem semente propria (`porDia` vai ate 100, abaixo dos 1.000 de cada dia); no jogo as missoes so
    // contam depois da primeira partida, quando a loja aparece
    const semente = (i: number) => testador * 100_000 + d * 1000 + i;
    for (let i = 0; i < opcoes.porDia; i++) {
      const primeira = d === 0 && i === 0;
      contar(jogar(semente(i), robo, primeira ? {} : { aoJogar }));
    }
    const banho = jogar(banhoSeed(day), robo, { mode: 'banho', aoJogar, sementeDoRobo: semente(999) });
    contar(banho);
    if (!banho.bateuTeto) somar('banho', BANHO_REWARD);

    porDia.push(ganho);
    carteira += ganho;
    MARCOS.forEach((valor, k) => {
      if (diaDoMarco[k] === null && carteira >= valor) diaDoMarco[k] = d + 1;
    });
    day = diaSeguinte(day);
  }
  return { porDia, diaDoMarco, fontes };
}

export interface ResumoDasSemanas {
  /** A media de laranjinhas por dia, entre todos os dias de todos os testadores. */
  porDia: number;
  /** A mesma media, separada por fonte. */
  fontesPorDia: Fontes;
  /** Para cada marco: o dia mediano em que chega (null se a maioria nao chega) e a fracao que chega. */
  marcos: { valor: number; mediana: number | null; chegam: number }[];
}

export function resumirSemanas(semanas: Semana[]): ResumoDasSemanas {
  const dias = semanas.flatMap((s) => s.porDia);
  const fontesPorDia = semFontes();
  for (const s of semanas) {
    for (const k of Object.keys(fontesPorDia) as (keyof Fontes)[]) fontesPorDia[k] += s.fontes[k] / Math.max(1, dias.length);
  }
  return {
    porDia: dias.length === 0 ? 0 : dias.reduce((a, b) => a + b, 0) / dias.length,
    fontesPorDia,
    marcos: MARCOS.map((valor, k) => {
      const chegou = semanas.map((s) => s.diaDoMarco[k] ?? Infinity);
      const mediana = percentil(chegou, 0.5);
      return {
        valor,
        mediana: Number.isFinite(mediana) ? mediana : null,
        chegam: semanas.length === 0 ? 0 : chegou.filter(Number.isFinite).length / semanas.length,
      };
    }),
  };
}
