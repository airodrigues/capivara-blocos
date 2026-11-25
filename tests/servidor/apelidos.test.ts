import { describe, expect, test } from 'vitest';
import { ADJETIVOS, MAX_TENTATIVAS_APELIDO, NOMES, sortearApelido } from '../../servidor/src/apelidos';

describe('as listas de apelidos', () => {
  test('os tamanhos estao nas faixas', () => {
    expect(NOMES.length).toBeGreaterThanOrEqual(60);
    expect(NOMES.length).toBeLessThanOrEqual(100);
    expect(ADJETIVOS.length).toBeGreaterThanOrEqual(30);
    expect(ADJETIVOS.length).toBeLessThanOrEqual(50);
  });

  test('nao ha palavra repetida, nem a mesma palavra nas duas listas', () => {
    const todas = [...NOMES, ...ADJETIVOS].map((p) => p.toLocaleLowerCase('pt-BR'));
    expect(new Set(todas).size).toBe(todas.length);
  });

  test('toda palavra comeca com maiuscula e so tem letras, inclusive acentuadas', () => {
    for (const p of [...NOMES, ...ADJETIVOS]) expect(p).toMatch(/^\p{Lu}\p{Ll}+$/u);
  });

  test('todo apelido possivel tem no maximo 24 caracteres sem o numero', () => {
    const maiorNome = Math.max(...NOMES.map((n) => n.length));
    const maiorAdj = Math.max(...ADJETIVOS.map((a) => a.length));
    expect(maiorNome + 1 + maiorAdj).toBeLessThanOrEqual(24);
  });
});

describe('sortearApelido', () => {
  test('com o sorteio fixo da o par esperado: nome + adjetivo', () => {
    const seq = [0, 0.999];
    let i = 0;
    const rand = () => seq[i++ % seq.length];
    expect(sortearApelido(rand, 0)).toBe(`${NOMES[0]} ${ADJETIVOS[ADJETIVOS.length - 1]}`);
  });

  test('ate a tentativa 19 nao tem numero; da 20 em diante, "... 2", "... 3"', () => {
    const rand = () => 0;
    expect(sortearApelido(rand, 19)).toBe(`${NOMES[0]} ${ADJETIVOS[0]}`);
    expect(sortearApelido(rand, 20)).toBe(`${NOMES[0]} ${ADJETIVOS[0]} 2`);
    expect(sortearApelido(rand, 21)).toBe(`${NOMES[0]} ${ADJETIVOS[0]} 3`);
    expect(MAX_TENTATIVAS_APELIDO).toBe(200);
  });
});
