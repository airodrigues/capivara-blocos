import { describe, expect, test } from 'vitest';
import { SIZE } from '../../src/core/board';
import { Game, replay, type Move } from '../../src/core/game';
import { banhoSeed, emptyBanho, finishBanho, settleBanho, type BanhoResult, type BanhoState } from '../../src/ui/banho';
import { CARD, CARD_LAYOUT, CARD_LAYOUT_BOTH, bandText, banhoCard, cardCell, cardLines, figureName } from '../../src/ui/cartao';
import { TONE_NAMES } from '../../src/ui/layout';

const DAY = '2026-11-23';

/** Joga o Banho de um dia ate o fim, sempre na primeira jogada que cabe (bandeja, coluna, linha). */
function playToEnd(day: string): BanhoResult {
  const game = new Game(banhoSeed(day), 'banho');
  while (!game.over) {
    let played = false;
    for (let tray = 0; tray < 3 && !played; tray++) {
      for (let row = 0; row < SIZE && !played; row++) {
        for (let col = 0; col < SIZE && !played; col++) played = game.play(tray, col, row) !== null;
      }
    }
    if (!played) throw new Error('o robo nao achou jogada numa partida que nao acabou');
  }
  return { day, seed: game.seed, score: game.score, moves: game.moves.map((m) => ({ ...m })) };
}

const finished = playToEnd(DAY);
const stateWith = (result: BanhoResult, best = result.score, streak = 1): BanhoState => ({ last: result, best, streak });

describe('o que vai no cartao', () => {
  test('sem Banho terminado nao ha cartao', () => {
    expect(banhoCard(emptyBanho(), [])).toBeNull();
  });

  test('a data por extenso, os pontos como no jogo, o nome do arquivo e o texto', () => {
    const result = { ...finished, score: finished.score };
    const card = banhoCard(stateWith(result), [])!;
    expect(card.day).toBe(DAY);
    expect(card.date).toBe('23 de novembro');
    expect(card.score).toBe(finished.score.toLocaleString('pt-BR'));
    expect(card.fileName).toBe('capivara-blocos-banho-2026-11-23.png');
    expect(card.shareText).toBe(`Banho do Dia 23/11: ${card.score} pontos · Capivara Blocos`);
  });

  test('o tabuleiro e o final, refeito pela semente e pelas jogadas', () => {
    const card = banhoCard(stateWith(finished), ['chapeu', 'patinho', 'flor'])!;
    const board = replay(finished.seed, finished.moves, 'banho').board;
    expect(card.board).toHaveLength(SIZE);
    for (let r = 0; r < SIZE; r++) {
      expect(card.board[r]).toHaveLength(SIZE);
      for (let c = 0; c < SIZE; c++) {
        const cell = board[r][c];
        expect(card.board[r][c]).toEqual(cell ? cardCell(cell, ['chapeu', 'patinho', 'flor']) : null);
      }
    }
    // a partida acabou com capivaras no tabuleiro: o desenho nao e vazio
    expect(card.board.flat().some((cell) => cell !== null)).toBe(true);
  });

  test('o mesmo cartao sai do fim do Banho e do painel de ja jogado (vem so do que esta guardado)', () => {
    const state = finishBanho(emptyBanho(), finished);
    expect(banhoCard(state, ['flor'])).toEqual(banhoCard(JSON.parse(JSON.stringify(state)) as BanhoState, ['flor']));
  });

  test('"Seu melhor Banho!" quando os pontos sao o melhor Banho (tambem o primeiro e o empate)', () => {
    expect(banhoCard(finishBanho(emptyBanho(), finished), [])!.record).toBe(true);
    expect(banhoCard(stateWith(finished, finished.score), [])!.record).toBe(true);
    expect(banhoCard(stateWith(finished, finished.score + 1), [])!.record).toBe(false);
  });

  test('a sequencia aparece a partir de 2 dias seguidos, a guardada com o resultado', () => {
    expect(banhoCard(stateWith(finished, finished.score, 1), [])!.streak).toBeNull();
    expect(banhoCard(stateWith(finished, finished.score, 2), [])!.streak).toBe('2 dias seguidos');
    expect(banhoCard(stateWith(finished, finished.score, 1234), [])!.streak).toBe('1.234 dias seguidos');
  });
});

describe('a faixa do servidor no cartao', () => {
  test('sem faixa (antes do servidor responder, ou poucos jogadores), o cartao fica como antes', () => {
    expect(banhoCard(finishBanho(emptyBanho(), finished), [])!.band).toBeNull();
  });

  test('com a faixa guardada: "Melhor que 72% dos jogadores"', () => {
    const state = settleBanho(finishBanho(emptyBanho(), finished), DAY, 72);
    expect(banhoCard(state, [])!.band).toBe('Melhor que 72% dos jogadores');
    expect(bandText(1)).toBe('Melhor que 1% dos jogadores');
    // a faixa tambem volta do guardado: o cartao do fim e o de "ja jogado hoje" ficam iguais
    expect(banhoCard(JSON.parse(JSON.stringify(state)) as BanhoState, [])).toEqual(banhoCard(state, []));
  });

  test('so o recorde ou so a faixa: a linha do recorde, e o tabuleiro de sempre', () => {
    expect(cardLines({ record: true, band: null })).toEqual({ record: CARD_LAYOUT.record, band: null, board: CARD_LAYOUT.board });
    expect(cardLines({ record: false, band: 'x' })).toEqual({ record: null, band: CARD_LAYOUT.record, board: CARD_LAYOUT.board });
    expect(cardLines({ record: false, band: null })).toEqual({ record: null, band: null, board: CARD_LAYOUT.board });
  });

  test('recorde e faixa juntos: duas linhas e o tabuleiro um pouco menor, nas proporcoes do jogo', () => {
    const L = cardLines({ record: true, band: 'x' });
    expect(L).toEqual(CARD_LAYOUT_BOTH);
    const { frame, cell, step, pad } = L.board;
    expect(frame.w).toBe(frame.h);
    expect(frame.x * 2 + frame.w).toBe(CARD.w);
    expect(pad * 2 + step * (SIZE - 1) + cell).toBe(frame.w);
    expect(step / cell).toBeCloseTo(46 / 44, 1);
    // em ordem, sem encostar: pontos, recorde, faixa, tabuleiro, sequencia
    expect(CARD_LAYOUT.score.y + CARD_LAYOUT.score.size / 2).toBeLessThan(L.record!.y - L.record!.size / 2);
    expect(L.record!.y + L.record!.size / 2).toBeLessThan(L.band!.y - L.band!.size / 2);
    expect(L.band!.y + L.band!.size / 2).toBeLessThan(frame.y);
    expect(frame.y + frame.h).toBeLessThan(CARD_LAYOUT.streak.y - CARD_LAYOUT.streak.size / 2);
  });
});

describe('resultado guardado estragado nao da cartao (nem erro)', () => {
  test('jogada impossivel', () => {
    const bad: Move[] = [...finished.moves];
    bad[0] = { tray: 0, col: 7, row: 7 };
    bad[1] = { tray: 0, col: 7, row: 7 };
    expect(() => banhoCard(stateWith({ ...finished, moves: bad }), [])).not.toThrow();
    expect(banhoCard(stateWith({ ...finished, moves: bad }), [])).toBeNull();
  });

  test('pontos que nao conferem com as jogadas', () => {
    expect(banhoCard(stateWith({ ...finished, score: finished.score + 10 }), [])).toBeNull();
  });

  test('partida que nao chegou ao fim', () => {
    const cut = { ...finished, moves: finished.moves.slice(0, 2) };
    const partial = replay(cut.seed, cut.moves, 'banho');
    expect(banhoCard(stateWith({ ...cut, score: partial.score }), [])).toBeNull();
  });

  test('semente de outro dia', () => {
    expect(banhoCard(stateWith({ ...finished, day: '2026-11-24' }), [])).toBeNull();
  });
});

describe('o que cada capivara leva na cabeca (como CapyTile.wornName)', () => {
  const bando = ['chapeu', 'patinho', 'flor'] as const;

  test('o tom pelo nome da figura', () => {
    for (let tone = 0; tone < TONE_NAMES.length; tone++) {
      expect(cardCell({ tone, orange: false, visual: null, friend: null }, []).tone).toBe(TONE_NAMES[tone]);
    }
  });

  test('o amigo vence a laranjinha e o acessorio; a laranjinha vence o acessorio', () => {
    expect(cardCell({ tone: 0, orange: true, visual: 0, friend: 3 }, bando).worn).toBe('amigo_sapo');
    expect(cardCell({ tone: 0, orange: true, visual: 0, friend: null }, bando).worn).toBe('acess_laranjinha');
    expect(cardCell({ tone: 0, orange: false, visual: 0, friend: null }, bando).worn).toBe('acess_chapeu');
    expect(cardCell({ tone: 0, orange: false, visual: 2, friend: null }, bando).worn).toBe('acess_flor');
    expect(cardCell({ tone: 0, orange: false, visual: null, friend: null }, bando).worn).toBeNull();
  });

  test('o acessorio vem do bando do jogador; bando vazio, ninguem usa nada', () => {
    expect(cardCell({ tone: 1, orange: false, visual: 1, friend: null }, ['coroa']).worn).toBe('acess_coroa');
    expect(cardCell({ tone: 1, orange: false, visual: 1, friend: null }, []).worn).toBeNull();
  });

  test('figureName separa pasta e nome', () => {
    expect(figureName('amigo_sapo')).toEqual({ kind: 'amigo', name: 'sapo' });
    expect(figureName('acess_laranjinha')).toEqual({ kind: 'acess', name: 'laranjinha' });
  });
});

describe('as medidas do cartao', () => {
  test('retrato 4:5, do tamanho que o WhatsApp mostra inteiro', () => {
    expect(CARD).toEqual({ w: 1080, h: 1350 });
  });

  test('o tabuleiro e quadrado, centrado, com as 8 casas dentro da moldura e as proporcoes do jogo', () => {
    const { frame, cell, step, pad } = CARD_LAYOUT.board;
    expect(frame.w).toBe(frame.h);
    expect(frame.x * 2 + frame.w).toBe(CARD.w);
    expect(pad * 2 + step * (SIZE - 1) + cell).toBe(frame.w);
    // no jogo a casa tem 44 pontos e o passo 46
    expect(step / cell).toBeCloseTo(46 / 44, 1);
  });

  test('as linhas ficam em ordem, sem encostar no tabuleiro nem sair do cartao', () => {
    const L = CARD_LAYOUT;
    expect(L.title.y).toBeLessThan(L.date.y);
    expect(L.date.y).toBeLessThan(L.score.y);
    expect(L.score.y).toBeLessThan(L.record.y);
    expect(L.record.y + L.record.size / 2).toBeLessThan(L.board.frame.y);
    expect(L.board.frame.y + L.board.frame.h).toBeLessThan(L.streak.y - L.streak.size / 2);
    expect(L.streak.y).toBeLessThan(L.footer.y);
    expect(L.footer.y + L.footer.size / 2).toBeLessThan(CARD.h);
  });
});
