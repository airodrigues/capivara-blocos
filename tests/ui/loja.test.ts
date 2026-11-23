import { describe, expect, test } from 'vitest';
import { ACCESSORIES, DEFAULT_BANDO } from '../../src/ui/bando';
import {
  ACCESSORY_PRICES, ACCESSORY_TITLES, FREE_ACCESSORIES, PRICE_COMMON, PRICE_RARE,
  HELP_PRICES, buyAccessory, earnOranges, missingForHelp, missingOranges, ownedBando, parseOwned, parseWallet, payHelp, toggleOwned,
} from '../../src/ui/loja';

describe('loja', () => {
  test('os 7 acessorios tem nome e preco: 3 de graca (o bando inicial), 2 comuns e 2 raros', () => {
    for (const item of ACCESSORIES) expect(ACCESSORY_TITLES[item]).not.toBe('');
    expect(FREE_ACCESSORIES).toEqual(['chapeu', 'patinho', 'flor']);
    expect([...FREE_ACCESSORIES].sort()).toEqual([...DEFAULT_BANDO].sort());
    expect(ACCESSORIES.filter((a) => ACCESSORY_PRICES[a] === PRICE_COMMON)).toEqual(['toalhinha', 'gorro']);
    expect(ACCESSORIES.filter((a) => ACCESSORY_PRICES[a] === PRICE_RARE)).toEqual(['oculos', 'coroa']);
    expect(PRICE_COMMON).toBe(150);
    expect(PRICE_RARE).toBe(400);
  });

  test('a carteira guardada e um inteiro que nunca fica negativo; texto estragado vale zero', () => {
    expect(parseWallet(null)).toBe(0);
    expect(parseWallet('0')).toBe(0);
    expect(parseWallet('137')).toBe(137);
    expect(parseWallet('-5')).toBe(0);
    expect(parseWallet('12.7')).toBe(12);
    expect(parseWallet('laranja')).toBe(0);
    expect(parseWallet('')).toBe(0);
    expect(parseWallet('Infinity')).toBe(0);
    expect(parseWallet('1e400')).toBe(0);
  });

  test('ganhar laranjinhas soma na carteira; quantia que nao e inteiro positivo nao muda nada', () => {
    expect(earnOranges(10, 1)).toBe(11);
    expect(earnOranges(10, 15)).toBe(25);
    expect(earnOranges(10, 0)).toBe(10);
    expect(earnOranges(10, -3)).toBe(10);
    expect(earnOranges(10, 1.5)).toBe(10);
    expect(earnOranges(10, Number.NaN)).toBe(10);
  });

  test('na primeira vez o jogador tem os de graca e o que ja estava no bando dele', () => {
    expect(parseOwned(null, DEFAULT_BANDO)).toEqual(['chapeu', 'patinho', 'flor']);
    // quem ja jogava com oculos e coroa no bando nao perde nada
    expect(parseOwned(null, ['oculos', 'coroa'])).toEqual(['chapeu', 'patinho', 'flor', 'oculos', 'coroa']);
    expect(parseOwned(null, [])).toEqual(['chapeu', 'patinho', 'flor']);
  });

  test('depois da primeira vez vale o que esta guardado, e os de graca nunca somem', () => {
    // o bando ja nao da nada: so a lista guardada conta
    expect(parseOwned('["gorro"]', ['oculos'])).toEqual(['chapeu', 'patinho', 'flor', 'gorro']);
    expect(parseOwned('[]', ['oculos'])).toEqual(['chapeu', 'patinho', 'flor']);
    expect(parseOwned('["coroa","laranjinha",7,"coroa","toalhinha"]', [])).toEqual(['chapeu', 'toalhinha', 'patinho', 'flor', 'coroa']);
  });

  test('lista guardada estragada: ficam os de graca e o que esta no bando', () => {
    expect(parseOwned('isto nao e json', ['gorro'])).toEqual(['chapeu', 'patinho', 'flor', 'gorro']);
    expect(parseOwned('{"a":1}', [])).toEqual(['chapeu', 'patinho', 'flor']);
  });

  test('quanto falta para comprar', () => {
    expect(missingOranges(0, 'gorro')).toBe(150);
    expect(missingOranges(20, 'gorro')).toBe(130);
    expect(missingOranges(150, 'gorro')).toBe(0);
    expect(missingOranges(999, 'coroa')).toBe(0);
    expect(missingOranges(0, 'chapeu')).toBe(0);
  });

  test('comprar tira o preco da carteira e poe o acessorio entre os do jogador', () => {
    const owned = parseOwned(null, DEFAULT_BANDO);
    const r = buyAccessory(500, owned, 'coroa');
    expect(r).toEqual({ bought: true, wallet: 100, owned: ['chapeu', 'patinho', 'flor', 'coroa'] });
    // a lista de entrada nao muda
    expect(owned).toEqual(['chapeu', 'patinho', 'flor']);
  });

  test('com o saldo exato a compra sai e a carteira fica em zero', () => {
    expect(buyAccessory(150, ['chapeu'], 'toalhinha')).toEqual({ bought: true, wallet: 0, owned: ['chapeu', 'toalhinha'] });
  });

  test('sem laranjinhas suficientes nada muda', () => {
    expect(buyAccessory(149, ['chapeu'], 'gorro')).toEqual({ bought: false, wallet: 149, owned: ['chapeu'] });
    expect(buyAccessory(0, ['chapeu'], 'oculos')).toEqual({ bought: false, wallet: 0, owned: ['chapeu'] });
  });

  test('o que o jogador ja tem nao e cobrado de novo', () => {
    expect(buyAccessory(900, ['chapeu', 'gorro'], 'gorro')).toEqual({ bought: false, wallet: 900, owned: ['chapeu', 'gorro'] });
    expect(buyAccessory(900, ['chapeu'], 'chapeu')).toEqual({ bought: false, wallet: 900, owned: ['chapeu'] });
  });

  test('comprar tudo, um por um, nunca deixa a carteira negativa', () => {
    let wallet = 1100;
    let owned = parseOwned(null, []);
    for (const item of ACCESSORIES) ({ wallet, owned } = buyAccessory(wallet, owned, item));
    expect(wallet).toBe(0);
    expect(owned).toEqual([...ACCESSORIES]);
    expect(buyAccessory(wallet, owned, 'coroa').bought).toBe(false);
  });

  test('o bando so guarda acessorio que o jogador tem', () => {
    expect(ownedBando(['oculos', 'chapeu', 'coroa'], ['chapeu', 'coroa'])).toEqual(['chapeu', 'coroa']);
    expect(ownedBando([], ['chapeu'])).toEqual([]);
  });

  test('tocar num acessorio que o jogador tem poe ou tira do bando, ate 3; no que falta, nada muda', () => {
    const owned = ['chapeu', 'patinho', 'flor', 'gorro'] as const;
    expect(toggleOwned(['chapeu'], owned, 'gorro')).toEqual(['chapeu', 'gorro']);
    expect(toggleOwned(['chapeu', 'gorro'], owned, 'gorro')).toEqual(['chapeu']);
    expect(toggleOwned(['chapeu'], owned, 'coroa')).toEqual(['chapeu']);
    expect(toggleOwned(['chapeu', 'patinho', 'flor'], owned, 'gorro')).toEqual(['chapeu', 'patinho', 'flor']);
  });
});

describe('ajudas pagas com laranjinhas', () => {
  test('os precos sao os do plano', () => {
    expect(HELP_PRICES).toEqual({ troca: 30, chuveirada: 40, reviver: 60 });
  });

  test('faltam diz quanto falta na carteira; zero quando ja da', () => {
    expect(missingForHelp(0, 'troca')).toBe(30);
    expect(missingForHelp(18, 'troca')).toBe(12);
    expect(missingForHelp(30, 'troca')).toBe(0);
    expect(missingForHelp(59, 'reviver')).toBe(1);
    expect(missingForHelp(500, 'reviver')).toBe(0);
    expect(missingForHelp(0, 'chuveirada')).toBe(40);
    expect(missingForHelp(39, 'chuveirada')).toBe(1);
    expect(missingForHelp(40, 'chuveirada')).toBe(0);
  });

  test('pagar desconta o preco; sem saldo nada muda e a carteira nunca fica negativa', () => {
    expect(payHelp(100, 'troca')).toEqual({ paid: true, wallet: 70 });
    expect(payHelp(30, 'troca')).toEqual({ paid: true, wallet: 0 });
    expect(payHelp(29, 'troca')).toEqual({ paid: false, wallet: 29 });
    expect(payHelp(60, 'reviver')).toEqual({ paid: true, wallet: 0 });
    expect(payHelp(59, 'reviver')).toEqual({ paid: false, wallet: 59 });
    expect(payHelp(0, 'reviver')).toEqual({ paid: false, wallet: 0 });
    expect(payHelp(100, 'chuveirada')).toEqual({ paid: true, wallet: 60 });
    expect(payHelp(40, 'chuveirada')).toEqual({ paid: true, wallet: 0 });
    expect(payHelp(39, 'chuveirada')).toEqual({ paid: false, wallet: 39 });
  });

  test('uma carteira paga trocas ate nao dar mais', () => {
    let wallet = 100;
    let used = 0;
    for (let i = 0; i < 10; i++) {
      const pay = payHelp(wallet, 'troca');
      wallet = pay.wallet;
      if (pay.paid) used++;
    }
    expect([used, wallet]).toEqual([3, 10]);
  });
});
