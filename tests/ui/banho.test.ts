import { describe, expect, test } from 'vitest';
import { Game } from '../../src/core/game';
import {
  BANHO_REWARD, banhoSeed, emptyBanho, finishBanho, isBand, isDay, settleBanho, verifyBanho, longDay, parseBanho, parseBanhoGame, playedOn, previousDay,
  serializeBanho, serializeBanhoGame, shortDay, streakOn, type BanhoResult,
} from '../../src/ui/banho';
import { dayKey } from '../../src/ui/missoes';

const result = (day: string, score = 1000): BanhoResult => ({ day, seed: banhoSeed(day), score, moves: [{ tray: 0, col: 1, row: 2 }] });

describe('dia e semente', () => {
  test('o Banho vale 20 laranjinhas', () => {
    expect(BANHO_REWARD).toBe(20);
  });

  test('a semente sai do dia: igual o dia inteiro, outra no dia seguinte, e nao e a das missoes', () => {
    expect(banhoSeed('2026-11-23')).toBe(banhoSeed('2026-11-23'));
    expect(banhoSeed('2026-11-24')).not.toBe(banhoSeed('2026-11-23'));
    const seeds = new Set(Array.from({ length: 60 }, (_, i) => banhoSeed(dayKey(new Date(2026, 0, 1 + i)))));
    expect(seeds.size).toBe(60);
  });

  test('a mesma data no relogio da o mesmo Banho de manha e de noite', () => {
    const morning = new Game(banhoSeed(dayKey(new Date(2026, 10, 23, 0, 5))), 'banho');
    const night = new Game(banhoSeed(dayKey(new Date(2026, 10, 23, 23, 55))), 'banho');
    expect(night.tray).toEqual(morning.tray);
  });

  test('dia anterior pela conta do calendario, com virada de mes, de ano e ano bissexto', () => {
    expect(previousDay('2026-11-23')).toBe('2026-11-22');
    expect(previousDay('2026-12-01')).toBe('2026-11-30');
    expect(previousDay('2027-01-01')).toBe('2026-12-31');
    expect(previousDay('2028-03-01')).toBe('2028-02-29');
    expect(previousDay('2027-03-01')).toBe('2027-02-28');
  });

  test('so vale dia que existe, no formato do dayKey', () => {
    expect(isDay('2026-11-23')).toBe(true);
    expect(isDay('2026-02-30')).toBe(false);
    expect(isDay('2026-11-3')).toBe(false);
    expect(isDay(20261123)).toBe(false);
  });

  test('o dia na tela', () => {
    expect(shortDay('2026-11-23')).toBe('23/11');
    expect(longDay('2026-11-03')).toBe('3 de novembro');
    expect(longDay('2027-03-01')).toBe('1 de março');
  });
});

describe('resultado e dias seguidos', () => {
  test('o primeiro Banho comeca a sequencia e vira o melhor', () => {
    const s = finishBanho(emptyBanho(), result('2026-11-23', 4200));
    // ainda sem faixa, e esperando ser enviado ao servidor
    expect(s).toEqual({ last: result('2026-11-23', 4200), best: 4200, streak: 1, band: null, pending: true });
    expect(playedOn(s, '2026-11-23')).toBe(true);
    expect(playedOn(s, '2026-11-24')).toBe(false);
  });

  test('dia seguido soma; pular um dia recomeca em 1', () => {
    let s = finishBanho(emptyBanho(), result('2026-11-29', 100));
    s = finishBanho(s, result('2026-11-30', 300));
    s = finishBanho(s, result('2026-12-01', 200));
    expect(s.streak).toBe(3);
    expect(s.best).toBe(300);
    s = finishBanho(s, result('2026-12-03', 50));
    expect(s.streak).toBe(1);
    expect(s.best).toBe(300);
    expect(s.last?.score).toBe(50);
  });

  test('o mesmo dia nao entra duas vezes: vale o primeiro e o estado volta igual', () => {
    const s = finishBanho(emptyBanho(), result('2026-11-23', 700));
    expect(finishBanho(s, result('2026-11-23', 9999))).toBe(s);
  });

  test('a sequencia vale hoje e amanha; depois disso zera', () => {
    let s = finishBanho(emptyBanho(), result('2026-11-22'));
    s = finishBanho(s, result('2026-11-23'));
    expect(streakOn(s, '2026-11-23')).toBe(2);
    expect(streakOn(s, '2026-11-24')).toBe(2);
    expect(streakOn(s, '2026-11-25')).toBe(0);
    expect(streakOn(emptyBanho(), '2026-11-23')).toBe(0);
  });

  test('o resultado guarda semente e jogadas, e o guardado volta igual', () => {
    const s = finishBanho(emptyBanho(), result('2026-11-23', 1234));
    expect(parseBanho(serializeBanho(s))).toEqual(s);
  });
});

describe('lendo o Banho guardado', () => {
  test('nada guardado ou texto estragado comeca do zero', () => {
    for (const text of [null, '', 'xyz', '[]', 'null', '42', '{"last": 3}']) expect(parseBanho(text), String(text)).toEqual(emptyBanho());
  });

  test('cada parte vale por si', () => {
    const good = result('2026-11-23', 800);
    // melhor estragado: fica o do ultimo Banho
    expect(parseBanho(JSON.stringify({ last: good, best: 'muito', streak: 4 }))).toEqual({ last: good, best: 800, streak: 4, band: null, pending: false });
    // sequencia estragada com um Banho guardado: conta 1
    expect(parseBanho(JSON.stringify({ last: good, best: 900, streak: -2 }))).toEqual({ last: good, best: 900, streak: 1, band: null, pending: false });
    // ultimo estragado (dia que nao existe, jogada fora da bandeja, pontos negativos): some, e a sequencia junto
    for (const last of [{ ...good, day: '2026-13-01' }, { ...good, moves: [{ tray: 5, col: 0, row: 0 }] }, { ...good, score: -1 }]) {
      expect(parseBanho(JSON.stringify({ last, best: 900, streak: 4 }))).toEqual({ last: null, best: 900, streak: 0 });
    }
  });
});

describe('a faixa do servidor e o envio pendente', () => {
  test('guardado de antes do servidor: sem faixa e sem envio pendente', () => {
    const good = result('2026-11-23', 800);
    expect(parseBanho(JSON.stringify({ last: good, best: 800, streak: 1 }))).toMatchObject({ band: null, pending: false });
  });

  test('a faixa e o pendente voltam do guardado; faixa fora de 1 a 99 vira null', () => {
    const good = result('2026-11-23', 800);
    expect(parseBanho(JSON.stringify({ last: good, best: 800, streak: 1, band: 72, pending: true }))).toMatchObject({ band: 72, pending: true });
    for (const band of [0, 100, 50.5, '72', -3]) {
      expect(parseBanho(JSON.stringify({ last: good, best: 800, streak: 1, band, pending: 'sim' }))).toMatchObject({ band: null, pending: false });
    }
    expect(isBand(1) && isBand(99) && !isBand(0) && !isBand(100)).toBe(true);
  });

  test('a resposta do servidor guarda a faixa e tira o pendente', () => {
    const s = finishBanho(emptyBanho(), result('2026-11-23', 800));
    expect(settleBanho(s, '2026-11-23', 72)).toEqual({ ...s, band: 72, pending: false });
    // recusado ou ainda sem faixa: sem faixa, e nao tenta de novo
    expect(settleBanho(s, '2026-11-23', null)).toEqual({ ...s, band: null, pending: false });
    expect(parseBanho(serializeBanho(settleBanho(s, '2026-11-23', 72)))).toEqual(settleBanho(s, '2026-11-23', 72));
  });

  test('resposta de outro dia chega tarde: nada muda', () => {
    const s = finishBanho(emptyBanho(), result('2026-11-24', 800));
    expect(settleBanho(s, '2026-11-23', 72)).toBe(s);
    expect(settleBanho(emptyBanho(), '2026-11-23', 72)).toEqual(emptyBanho());
  });

  test('um Banho novo comeca sem a faixa do anterior', () => {
    const s = settleBanho(finishBanho(emptyBanho(), result('2026-11-23', 800)), '2026-11-23', 72);
    expect(finishBanho(s, result('2026-11-24', 100))).toMatchObject({ band: null, pending: true });
  });
});

describe('a conferencia do resultado (a mesma do cartao e do servidor)', () => {
  test('um Banho jogado ate o fim confere e devolve a partida refeita', () => {
    const game = new Game(banhoSeed('2026-11-23'), 'banho');
    for (let guard = 0; !game.over && guard < 5000; guard++) {
      const tray = game.tray.findIndex((p) => p !== null);
      let played = false;
      for (let row = 0; row < 8 && !played; row++) for (let col = 0; col < 8 && !played; col++) played = game.play(tray, col, row) !== null;
      if (!played) for (let t = 0; t < 3 && !played; t++) for (let row = 0; row < 8 && !played; row++) for (let col = 0; col < 8 && !played; col++) played = game.play(t, col, row) !== null;
    }
    const done: BanhoResult = { day: '2026-11-23', seed: game.seed, score: game.score, moves: game.moves };
    expect(verifyBanho(done)?.score).toBe(game.score);
    expect(verifyBanho({ ...done, score: done.score + 1 })).toBeNull();
    expect(verifyBanho({ ...done, day: '2026-11-24' })).toBeNull();
    expect(verifyBanho({ ...done, moves: done.moves.slice(0, 1), score: 0 })).toBeNull();
    expect(verifyBanho({ ...done, moves: [{ tray: 0, col: 7, row: 7 }, { tray: 0, col: 7, row: 7 }] })).toBeNull();
  });
});

describe('Banho em andamento', () => {
  const day = '2026-11-23';

  test('guardar e ler de volta da a mesma partida, no modo Banho', () => {
    const g = new Game(banhoSeed(day), 'banho');
    g.play(0, 0, 0) ?? g.play(1, 0, 0) ?? g.play(2, 0, 0);
    const back = parseBanhoGame(serializeBanhoGame(day, g))!;
    expect(back.day).toBe(day);
    expect(back.game.mode).toBe('banho');
    expect(back.game.snapshot()).toEqual(g.snapshot());
  });

  test('nada guardado, texto estragado, partida do Classico, semente de outro dia ou partida acabada dao null', () => {
    const banho = new Game(banhoSeed(day), 'banho');
    const classic = new Game(banhoSeed(day));
    const over = Game.restore({ ...banho.snapshot(), over: true });
    for (const text of [
      null, '', '{', '[]', JSON.stringify({ day }), JSON.stringify({ day: 'ontem', game: banho.snapshot() }),
      serializeBanhoGame(day, classic), serializeBanhoGame('2026-11-24', banho), serializeBanhoGame(day, over),
      JSON.stringify({ day, game: { mode: 'banho', seed: banhoSeed(day) } }),
    ]) {
      expect(parseBanhoGame(text), String(text)).toBeNull();
    }
  });
});
