import { describe, expect, test } from 'vitest';
import { compartilharNoApp, escolherVoltar } from '../../src/ui/plataforma';

const card = { fileName: 'banho-2026-11-24.png', shareText: 'Fiz 3.490 no Banho do Dia!' };

function deps(opts: { gravar?: () => Promise<string>; compartilhar?: () => Promise<void> } = {}) {
  const log: string[] = [];
  return {
    log,
    deps: {
      gravar: (nome: string, base64: string) => {
        log.push(`gravar ${nome} ${base64}`);
        return opts.gravar ? opts.gravar() : Promise.resolve(`file:///cache/${nome}`);
      },
      compartilhar: (uri: string, texto: string) => {
        log.push(`compartilhar ${uri} ${texto}`);
        return opts.compartilhar ? opts.compartilhar() : Promise.resolve();
      },
    },
  };
}

describe('compartilhar o cartao dentro do app', () => {
  test('grava a imagem com o nome do cartao e abre a folha do Android com o arquivo e o texto', async () => {
    const { log, deps: d } = deps();
    expect(await compartilharNoApp('QUJD', card, d)).toBe('shared');
    expect(log).toEqual(['gravar banho-2026-11-24.png QUJD', 'compartilhar file:///cache/banho-2026-11-24.png Fiz 3.490 no Banho do Dia!']);
  });

  test('desistir na folha do Android e "cancelou", nao "salvou"', async () => {
    const { deps: d } = deps({ compartilhar: () => Promise.reject(new Error('Share canceled')) });
    expect(await compartilharNoApp('QUJD', card, d)).toBe('cancelled');
  });

  test('se gravar falha, nao abre a folha e nao quebra', async () => {
    const { log, deps: d } = deps({ gravar: () => Promise.reject(new Error('sem espaco')) });
    expect(await compartilharNoApp('QUJD', card, d)).toBe('cancelled');
    expect(log.filter((l) => l.startsWith('compartilhar'))).toEqual([]);
  });
});

describe('o botao voltar do Android', () => {
  test('fecha primeiro o album, depois a loja, depois o painel do jogo', () => {
    expect(escolherVoltar({ album: true, loja: false, painel: true })).toBe('album');
    expect(escolherVoltar({ album: false, loja: true, painel: true })).toBe('loja');
    expect(escolherVoltar({ album: false, loja: false, painel: true })).toBe('painel');
  });

  test('sem nada aberto, poe o app em segundo plano', () => {
    expect(escolherVoltar({ album: false, loja: false, painel: false })).toBe('minimizar');
  });

  test('a tela do ranking fecha antes do painel do jogo que ficou embaixo dela', () => {
    expect(escolherVoltar({ album: false, loja: false, ranking: true, painel: true })).toBe('ranking');
    expect(escolherVoltar({ album: false, loja: false, ranking: false, painel: true })).toBe('painel');
  });
});
