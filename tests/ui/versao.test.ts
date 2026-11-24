import { describe, expect, test } from 'vitest';
import { REPEAT_AFTER_MS, lerTentativa, lerVersao, precisaRecarregar } from '../../src/ui/versao';

const AGORA = 1_800_000_000_000;

describe('versao nova depois de um deploy', () => {
  test('recarrega quando o servidor ja esta em outra versao', () => {
    expect(precisaRecarregar('a1', 'b2', null, AGORA)).toBe(true);
  });

  test('na mesma versao, nada acontece', () => {
    expect(precisaRecarregar('a1', 'a1', null, AGORA)).toBe(false);
  });

  test('sem resposta do servidor (sem rede, resposta estranha), nada acontece', () => {
    expect(precisaRecarregar('a1', null, null, AGORA)).toBe(false);
  });

  test('acabou de recarregar para essa versao e ela nao chegou: nao recarrega de novo, para nao ficar em laco', () => {
    expect(precisaRecarregar('a1', 'b2', { versao: 'b2', quando: AGORA - 1000 }, AGORA)).toBe(false);
    expect(precisaRecarregar('a1', 'b2', { versao: 'b2', quando: AGORA - REPEAT_AFTER_MS + 1 }, AGORA)).toBe(false);
  });

  test('passado o intervalo, tenta de novo (o app instalado pode ficar aberto por dias)', () => {
    expect(precisaRecarregar('a1', 'b2', { versao: 'b2', quando: AGORA - REPEAT_AFTER_MS }, AGORA)).toBe(true);
  });

  test('ja recarregou para uma versao, e saiu outra depois: recarrega para a nova', () => {
    expect(precisaRecarregar('a1', 'c3', { versao: 'b2', quando: AGORA - 1000 }, AGORA)).toBe(true);
  });

  test('le a tentativa guardada e recusa o que esta estragado', () => {
    expect(lerTentativa(JSON.stringify({ versao: 'b2', quando: AGORA }))).toEqual({ versao: 'b2', quando: AGORA });
    expect(lerTentativa(null)).toBeNull();
    expect(lerTentativa('b2')).toBeNull();
    expect(lerTentativa(JSON.stringify({ versao: 'b2' }))).toBeNull();
    expect(lerTentativa(JSON.stringify({ versao: 3, quando: AGORA }))).toBeNull();
  });

  test('le a versao do versao.json e recusa o que nao e um texto curto', () => {
    expect(lerVersao({ versao: 'mf3k2a' })).toBe('mf3k2a');
    expect(lerVersao({ versao: '' })).toBeNull();
    expect(lerVersao({ versao: 3 })).toBeNull();
    expect(lerVersao({ versao: 'x'.repeat(100) })).toBeNull();
    expect(lerVersao(null)).toBeNull();
    expect(lerVersao('mf3k2a')).toBeNull();
  });
});
