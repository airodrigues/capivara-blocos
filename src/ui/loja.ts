/**
 * A loja: a carteira de laranjinhas, que fica guardada entre as partidas, e os acessorios que o jogador compra com
 * elas. A laranjinha e a unica moeda do jogo (ver o plano, "Pontuacao e economia"). O bando continua em bando.ts:
 * aqui fica o que o jogador tem e quanto custa o que falta. Sem DOM: a tela esta em lojaScreen.ts.
 */
import { ACCESSORIES, toggleBando, type Accessory } from './bando';
import type { SceneId } from './cenarios';

/** Precos do plano para acessorio comum e raro. */
export const PRICE_COMMON = 150;
export const PRICE_RARE = 400;

/** Quanto custa cada acessorio; os de preco zero ja vem com o jogo (sao os do bando inicial). */
export const ACCESSORY_PRICES: Record<Accessory, number> = {
  chapeu: 0,
  toalhinha: PRICE_COMMON,
  patinho: 0,
  flor: 0,
  oculos: PRICE_RARE,
  gorro: PRICE_COMMON,
  coroa: PRICE_RARE,
};

/** O nome de cada acessorio na tela. */
export const ACCESSORY_TITLES: Record<Accessory, string> = {
  chapeu: 'Chapéu',
  toalhinha: 'Toalhinha',
  patinho: 'Patinho',
  flor: 'Flor',
  oculos: 'Óculos',
  gorro: 'Gorro',
  coroa: 'Coroa',
};

/** O que a tela da loja mostra: a carteira, o que o jogador tem, o bando escolhido e os cenarios (ver cenarios.ts). */
export interface ShopState {
  wallet: number;
  owned: readonly Accessory[];
  bando: readonly Accessory[];
  scenes: { owned: readonly SceneId[]; active: SceneId };
}

/** O que a tela da loja pede ao jogo; cada pedido devolve o estado de depois dele (igual ao de antes se nada mudou). */
export interface ShopActions {
  buy(item: Accessory): ShopState;
  toggle(item: Accessory): ShopState;
  /** Compra o cenario e, comprado, ja o poe em uso. */
  buyScene(id: SceneId): ShopState;
  useScene(id: SceneId): ShopState;
}

/** Os acessorios que todo jogador tem, sem comprar. */
export const FREE_ACCESSORIES: Accessory[] = ACCESSORIES.filter((item) => ACCESSORY_PRICES[item] === 0);

const isAccessory = (value: unknown): value is Accessory => (ACCESSORIES as readonly unknown[]).includes(value);

/** Poe a lista na ordem da vitrine (a de `ACCESSORIES`), sem repetidos. */
const inShopOrder = (items: readonly Accessory[]): Accessory[] => ACCESSORIES.filter((item) => items.includes(item));

/** Le a carteira guardada no aparelho: um inteiro, nunca negativo. Sem nada guardado, ou com texto estragado, zero. */
export function parseWallet(text: string | null): number {
  if (text === null || text.trim() === '') return 0;
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Soma laranjinhas ganhas na carteira. Quantia que nao e inteiro positivo nao muda nada. */
export function earnOranges(wallet: number, amount: number): number {
  return Number.isInteger(amount) && amount > 0 ? wallet + amount : wallet;
}

/**
 * Le os acessorios que o jogador tem. Os de graca estao sempre na lista.
 * Sem nada guardado (o jogo ainda nao tinha loja neste aparelho) ou com texto estragado, o que esta no bando do
 * jogador tambem e dele: quem ja jogava com todos liberados nao perde o que escolheu.
 */
export function parseOwned(text: string | null, bando: readonly Accessory[]): Accessory[] {
  let saved: Accessory[] | null = null;
  if (text !== null) {
    try {
      const list: unknown = JSON.parse(text);
      if (Array.isArray(list)) saved = list.filter(isAccessory);
    } catch {
      /* texto estragado: vale o bando, como na primeira vez */
    }
  }
  return inShopOrder([...FREE_ACCESSORIES, ...(saved ?? bando)]);
}

/** Quantas laranjinhas faltam na carteira para comprar o acessorio; zero quando ja da. */
export function missingOranges(wallet: number, item: Accessory): number {
  return Math.max(0, ACCESSORY_PRICES[item] - wallet);
}

/**
 * Compra um acessorio. So sai se o jogador ainda nao o tem e a carteira cobre o preco; senao nada muda.
 * A carteira nunca fica negativa. Devolve sempre uma lista nova.
 */
export function buyAccessory(wallet: number, owned: readonly Accessory[], item: Accessory): { bought: boolean; wallet: number; owned: Accessory[] } {
  if (owned.includes(item) || missingOranges(wallet, item) > 0) return { bought: false, wallet, owned: owned.slice() };
  return { bought: true, wallet: wallet - ACCESSORY_PRICES[item], owned: inShopOrder([...owned, item]) };
}

/** O bando sem o que o jogador nao tem. */
export function ownedBando(bando: readonly Accessory[], owned: readonly Accessory[]): Accessory[] {
  return bando.filter((item) => owned.includes(item));
}

/** Liga ou desliga no bando um acessorio que o jogador tem (ver `toggleBando`); o que ele nao tem nao entra. */
export function toggleOwned(bando: readonly Accessory[], owned: readonly Accessory[], item: Accessory): Accessory[] {
  return owned.includes(item) ? toggleBando(bando, item) : bando.slice();
}

/**
 * As ajudas dentro da partida, o segundo uso da carteira (plano, "Ajudas (so no Classico)"). A regra de cada uma
 * esta no nucleo (`Game.swapTray`, `Game.shower`, `Game.revive`); aqui fica quanto custa.
 */
export type Help = 'troca' | 'chuveirada' | 'reviver';

/** Precos do plano: troca de bandeja 30, chuveirada 40, reviver 60. */
export const HELP_PRICES: Record<Help, number> = { troca: 30, chuveirada: 40, reviver: 60 };

/** Quantas laranjinhas faltam na carteira para usar a ajuda; zero quando ja da. */
export function missingForHelp(wallet: number, help: Help): number {
  return Math.max(0, HELP_PRICES[help] - wallet);
}

/** Paga uma ajuda. So sai se a carteira cobre o preco; senao nada muda. A carteira nunca fica negativa. */
export function payHelp(wallet: number, help: Help): { paid: boolean; wallet: number } {
  return missingForHelp(wallet, help) > 0 ? { paid: false, wallet } : { paid: true, wallet: wallet - HELP_PRICES[help] };
}
