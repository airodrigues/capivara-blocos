/**
 * O roteiro da festa do 1o lugar da semana (sem Pixi): o que a capivara faz a cada instante e onde estouram os fogos.
 * O desenho fica em `festaView.ts`. Roteiro: `orientacoes/orientacoes_festa_do_ranking.md`, secao 2, com a troca
 * de poses escolhida pelo dono em 25/11/2026: a A (taca no peito, quase de perfil) so na entrada e no 1o agachar; nos
 * pulos, a B (taca erguida, de frente) no chao e a C (no ar, patinhas encolhidas) no alto. Assim a cabeca e a taca
 * nao pulam de lugar a cada troca.
 */
import type { Rng } from '../core/rng';

export const DURACAO_FESTA_MS = 4000;
/** Altura da capivara A na festa, em pontos (dos pes ao alto das orelhas). */
export const ALTURA_FESTA = 180;
/** Dourado, turquesa, laranja e rosa. */
export const CORES_FESTA = [0xffc93c, 0x5ad7e6, 0xff8c32, 0xff6eaa];

export type PoseFesta = 'A' | 'B' | 'C';

export interface QuadroFesta {
  pose: PoseFesta;
  /** Deslocamento da capivara em relacao ao chao, em pontos, para baixo (negativo e no ar; positivo, abaixo do chao). */
  y: number;
  escalaX: number;
  escalaY: number;
  /** Tamanho da sombra no chao, de 0 a 1. */
  sombra: number;
  /** Quanto a tela escurece atras, de 0 a ~0,6. */
  escuro: number;
  /** Opacidade do texto "1o lugar da semana!". */
  texto: number;
  /** Posicao do brilho atravessando a taca, de 0 (antes) a 1 (ja passou). */
  brilho: number;
  /** Forca do tremor da tela (so na aterrissagem), de 0 a 1. */
  tremor: number;
  /** Opacidade da capivara e da sombra (tudo some no fim). */
  alfa: number;
  fim: boolean;
}

const ENTRADA_MS = 300;
const PULO_MS = 700;
const PULOS = 3;
const FIM_DOS_PULOS = ENTRADA_MS + PULOS * PULO_MS; // 2400
const SOME_EM = 3600;
const ESCURO = 0.62;
/** De onde ela surge (abaixo do chao) e a altura do pulo, em pontos. */
const ENTRADA_Y = 200;
const ALTURA_PULO = 95;
/** Fracoes do pulo: agachar, no ar, aterrissar. */
const AGACHA = 0.18;
const CAI = 0.85;

const easeOut = (u: number): number => 1 - (1 - u) * (1 - u);

export function quadroDaFesta(ms: number): QuadroFesta {
  if (ms >= DURACAO_FESTA_MS) {
    return { pose: 'B', y: 0, escalaX: 1, escalaY: 1, sombra: 0, escuro: 0, texto: 0, brilho: 1, tremor: 0, alfa: 0, fim: true };
  }
  const base = { escalaX: 1, escalaY: 1, sombra: 1, texto: 0, brilho: 0, tremor: 0, alfa: 1, fim: false };
  const escuro = ESCURO * Math.min(1, Math.max(0, ms) / ENTRADA_MS);

  if (ms < ENTRADA_MS) {
    const u = Math.max(0, ms) / ENTRADA_MS;
    // ela aparece ja subindo: comeca transparente e fica inteira em 1/3 da entrada
    return { ...base, pose: 'A', y: ENTRADA_Y * (1 - easeOut(u)) - 30 * Math.sin(Math.PI * u), sombra: easeOut(u), alfa: Math.min(1, 3 * u), escuro };
  }

  if (ms < FIM_DOS_PULOS) {
    const k = (ms - ENTRADA_MS) / PULO_MS;
    const i = Math.floor(k);
    const u = k - i;
    if (u < AGACHA) {
      const v = u / AGACHA;
      const sq = Math.sin((Math.PI / 2) * v);
      // a troca da A para a B fica no fundo do 1o agachar, onde o achatar esconde a mudanca
      const pose = i === 0 && v <= 0.8 ? 'A' : 'B';
      return { ...base, pose, y: 0, escalaX: 1 + 0.1 * sq, escalaY: 1 - 0.12 * sq, escuro };
    }
    if (u < CAI) {
      const v = (u - AGACHA) / (CAI - AGACHA);
      const h = ALTURA_PULO * Math.sin(Math.PI * v);
      const estica = Math.max(0, 0.08 * Math.cos(Math.PI * v));
      return {
        ...base,
        pose: v > 0.25 && v < 0.75 ? 'C' : 'B',
        y: -h,
        escalaX: 1 - 0.6 * estica,
        escalaY: 1 + estica,
        sombra: 1 - (0.55 * h) / ALTURA_PULO,
        escuro,
      };
    }
    const v = (u - CAI) / (1 - CAI);
    const sq = Math.sin(Math.PI * v);
    return { ...base, pose: 'B', y: 0, escalaX: 1 + 0.09 * sq, escalaY: 1 - 0.1 * sq, tremor: 1 - v, escuro };
  }

  const brilho = Math.min(1, Math.max(0, (ms - 2700) / 600));
  if (ms < SOME_EM) return { ...base, pose: 'B', y: 0, texto: 1, brilho, escuro };
  const resta = 1 - (ms - SOME_EM) / (DURACAO_FESTA_MS - SOME_EM);
  return { ...base, pose: 'B', y: 0, texto: resta, brilho, alfa: resta, sombra: resta, escuro: escuro * resta };
}

export interface EstouroFesta {
  ms: number;
  /** Posicao em pontos em relacao ao ponto de apoio da capivara (meio dos pes); y negativo e para cima. */
  x: number;
  y: number;
  cor: number;
}

/** De 4 a 6 estouros espalhados entre 0,5 e 3,6 s, acima do meio da capivara, alternando as 4 cores. */
export function estourosDaFesta(rng: Rng): EstouroFesta[] {
  const n = 4 + Math.floor(rng() * 3);
  const primeiraCor = Math.floor(rng() * CORES_FESTA.length);
  const out: EstouroFesta[] = [];
  for (let i = 0; i < n; i++) {
    const meio = 500 + (i * 2800) / (n - 1);
    out.push({
      ms: Math.round(Math.min(3600, Math.max(500, meio + (rng() * 2 - 1) * 120))),
      x: Math.round((rng() * 2 - 1) * 150),
      y: Math.round(-ALTURA_FESTA * (0.8 + rng() * 1.4)),
      cor: CORES_FESTA[(primeiraCor + i) % CORES_FESTA.length],
    });
  }
  return out;
}
