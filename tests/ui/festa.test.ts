import { describe, expect, test } from 'vitest';
import { createRng } from '../../src/core/rng';
import { ALTURA_FESTA, CORES_FESTA, DURACAO_FESTA_MS, estourosDaFesta, quadroDaFesta } from '../../src/ui/festa';

const passo = 5;
const tempos = (de: number, ate: number): number[] => {
  const out: number[] = [];
  for (let ms = de; ms <= ate; ms += passo) out.push(ms);
  return out;
};

describe('quadroDaFesta: o roteiro de ~4 s', () => {
  test('dura 4 s', () => {
    expect(DURACAO_FESTA_MS).toBe(4000);
  });

  test('em 0 a tela ainda nao escureceu e a capivara surge com a pose A (taca no peito)', () => {
    const q = quadroDaFesta(0);
    expect(q.escuro).toBe(0);
    expect(q.pose).toBe('A');
    expect(q.y).toBeGreaterThan(0); // ainda abaixo do chao: ela surge de baixo
    expect(q.fim).toBe(false);
  });

  test('3 pulos entre 300 e 2400 ms: y (para baixo) tem 3 minimos, C no alto e B no chao', () => {
    const ts = tempos(300, 2400);
    const ys = ts.map((ms) => quadroDaFesta(ms).y);
    const minimos: number[] = [];
    for (let i = 1; i < ys.length - 1; i++) if (ys[i] < ys[i - 1] && ys[i] <= ys[i + 1] && ys[i] < -20) minimos.push(ts[i]);
    expect(minimos).toHaveLength(3);
    for (const ms of minimos) expect(quadroDaFesta(ms).pose).toBe('C');
    // no chao (y 0) entre os pulos: B, menos antes da 1a decolagem, que ainda e a A
    const noChao = ts.filter((ms) => quadroDaFesta(ms).y === 0);
    expect(noChao.length).toBeGreaterThan(10);
    for (const ms of noChao) {
      const pose = quadroDaFesta(ms).pose;
      if (ms > minimos[0]) expect(pose).toBe('B');
      else expect(['A', 'B']).toContain(pose);
    }
    expect(quadroDaFesta(310).pose).toBe('A');
  });

  test('a capivara amassa no chao antes de pular e ao cair, e estica subindo', () => {
    const qs = tempos(300, 2400).map((ms) => quadroDaFesta(ms));
    expect(Math.min(...qs.map((q) => q.escalaY))).toBeLessThan(0.93);
    expect(Math.max(...qs.map((q) => q.escalaY))).toBeGreaterThan(1.03);
    for (const q of qs) if (q.escalaY < 1) expect(q.escalaX).toBeGreaterThan(1);
  });

  test('a sombra e menor no alto do pulo', () => {
    const ts = tempos(300, 2400);
    const alto = ts.reduce((a, b) => (quadroDaFesta(b).y < quadroDaFesta(a).y ? b : a));
    expect(quadroDaFesta(alto).sombra).toBeLessThan(0.6 * quadroDaFesta(300).sombra);
  });

  test('a tela treme de leve a cada aterrissagem, e so nela', () => {
    const ts = tempos(300, 4000);
    let tremores = 0;
    let antes = 0;
    for (const ms of ts) {
      const t = quadroDaFesta(ms).tremor;
      if (t > 0 && antes === 0) tremores++;
      if (t > 0) expect(quadroDaFesta(ms).y).toBe(0);
      antes = t;
    }
    expect(tremores).toBe(3);
  });

  test('pose final B de 2400 a 3600 ms, parada, com o texto e o brilho passando na taca', () => {
    const ts = tempos(2400, 3595);
    for (const ms of ts) {
      const q = quadroDaFesta(ms);
      expect(q.pose).toBe('B');
      expect(q.y).toBe(0);
      expect(q.texto).toBe(1);
    }
    const brilhos = ts.map((ms) => quadroDaFesta(ms).brilho);
    expect(Math.min(...brilhos)).toBe(0);
    expect(Math.max(...brilhos)).toBe(1);
    expect(quadroDaFesta(2000).texto).toBe(0);
  });

  test('de 3600 a 4000 tudo some; em 4000, fim', () => {
    expect(quadroDaFesta(3600).alfa).toBe(1);
    expect(quadroDaFesta(3800).alfa).toBeLessThan(1);
    expect(quadroDaFesta(3800).escuro).toBeLessThan(quadroDaFesta(3000).escuro);
    const ultimo = quadroDaFesta(3999);
    expect(ultimo.fim).toBe(false);
    const q = quadroDaFesta(4000);
    expect(q.fim).toBe(true);
    expect(q.alfa).toBe(0);
    expect(q.escuro).toBe(0);
    expect(quadroDaFesta(9000).fim).toBe(true);
  });
});

describe('estourosDaFesta', () => {
  test('de 4 a 6 estouros, entre 500 e 3600 ms, nas 4 cores, sempre acima do meio da capivara', () => {
    const cores = new Set<number>();
    for (let seed = 1; seed <= 200; seed++) {
      const es = estourosDaFesta(createRng(seed));
      expect(es.length).toBeGreaterThanOrEqual(4);
      expect(es.length).toBeLessThanOrEqual(6);
      for (const e of es) {
        expect(e.ms).toBeGreaterThanOrEqual(500);
        expect(e.ms).toBeLessThanOrEqual(3600);
        expect(CORES_FESTA).toContain(e.cor);
        expect(e.y).toBeLessThan(-ALTURA_FESTA / 2);
        cores.add(e.cor);
      }
    }
    expect(cores.size).toBe(4);
  });

  test('a mesma semente da os mesmos estouros', () => {
    expect(estourosDaFesta(createRng(9))).toEqual(estourosDaFesta(createRng(9)));
  });
});
