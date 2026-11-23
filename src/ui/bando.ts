/**
 * O bando: os ate 3 acessorios que o jogador escolheu para aparecer nas capivaras das pecas.
 * A laranjinha nao entra aqui: ela e a moeda que nasce em 1 de cada 8 capivaras, nao uma escolha.
 * O bando e trocado na tela "Meu bando" (lojaScreen.ts), e so entra nele o que o jogador tem (ver loja.ts).
 */
export const ACCESSORIES = ['chapeu', 'toalhinha', 'patinho', 'flor', 'oculos', 'gorro', 'coroa'] as const;
export type Accessory = (typeof ACCESSORIES)[number];

export const BANDO_MAX = 3;
export const DEFAULT_BANDO: Accessory[] = ['chapeu', 'patinho', 'flor'];

const isAccessory = (value: unknown): value is Accessory => (ACCESSORIES as readonly unknown[]).includes(value);

/**
 * Liga ou desliga um acessorio no bando. Com o bando cheio, ligar mais um nao muda nada:
 * o jogador tira um antes. Devolve sempre uma lista nova.
 */
export function toggleBando(bando: readonly Accessory[], item: Accessory): Accessory[] {
  if (bando.includes(item)) return bando.filter((a) => a !== item);
  return bando.length >= BANDO_MAX ? bando.slice() : [...bando, item];
}

/** Le o bando guardado no aparelho. Sem nada guardado, ou com texto que nao se entende, vale o bando inicial. */
export function parseBando(text: string | null): Accessory[] {
  if (text === null) return DEFAULT_BANDO.slice();
  try {
    const list: unknown = JSON.parse(text);
    if (!Array.isArray(list)) return DEFAULT_BANDO.slice();
    const out: Accessory[] = [];
    for (const item of list) if (isAccessory(item) && !out.includes(item) && out.length < BANDO_MAX) out.push(item);
    return out;
  } catch {
    return DEFAULT_BANDO.slice();
  }
}

/**
 * O acessorio da capivara que usa a vaga `visual` do bando (ver `Cell.visual` no nucleo).
 * Com menos de 3 acessorios no bando, as vagas dao a volta: o mesmo tanto de capivaras continua enfeitado.
 * Bando vazio: ninguem usa nada.
 */
export function accessoryFor(bando: readonly Accessory[], visual: number | null): Accessory | null {
  if (visual === null || bando.length === 0) return null;
  return bando[visual % bando.length];
}
