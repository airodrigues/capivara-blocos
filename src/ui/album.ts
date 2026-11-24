/**
 * O album: os amigos que o jogador ja coletou. Um amigo pega carona numa capivara e, quando a celula dela e limpa,
 * vai para o album; o repetido vira laranjinhas. O nucleo so conhece o numero do amigo (`Cell.friend`): aqui o numero
 * vira bicho, e aqui fica o que o jogador tem, guardado no aparelho.
 */
export const FRIENDS = [
  'passaro', 'tartaruga', 'pato', 'sapo', 'tucano', 'arara', 'joaninha', 'borboleta', 'colhereiro', 'caracol', 'abelha', 'jacare',
] as const;
export type Friend = (typeof FRIENDS)[number];

/** O nome de cada amigo na tela (`titulo` em arte/amigos/amigos_medidas.json). */
export const FRIEND_TITLES: Record<Friend, string> = {
  passaro: 'Pássaro',
  tartaruga: 'Tartaruga',
  pato: 'Pato',
  sapo: 'Sapo',
  tucano: 'Tucano',
  arara: 'Arara-azul',
  joaninha: 'Joaninha',
  borboleta: 'Borboleta',
  colhereiro: 'Colhereiro',
  caracol: 'Caracol',
  abelha: 'Abelha',
  jacare: 'Jacarezinho',
};

/**
 * O meio de cada amigo dentro da celula, em fracao dela (`centro_fracao` em arte/amigos/amigos_medidas.json).
 * A figura do amigo ocupa a caixa inteira da capivara; e em torno deste ponto que ele cresce ao voar para o album.
 */
export const FRIEND_CENTERS: Record<Friend, readonly [number, number]> = {
  passaro: [0.5273, 0.1243],
  tartaruga: [0.556, 0.1732],
  pato: [0.5697, 0.1309],
  sapo: [0.5358, 0.1562],
  tucano: [0.4655, 0.1784],
  arara: [0.498, 0.1484],
  joaninha: [0.5807, 0.1634],
  borboleta: [0.5365, 0.1504],
  colhereiro: [0.5039, 0.1543],
  caracol: [0.5397, 0.1354],
  abelha: [0.5267, 0.1556],
  jacare: [0.5365, 0.1595],
};

/**
 * Quantas laranjinhas vale um amigo que o jogador ja tem. O plano dizia 15; o robo de economia mostrou que, com o album
 * cheio em 2 ou 3 dias, o repetido virava quase um terco da renda, e o dono aprovou 5 (2026-11-24).
 */
export const REPEAT_ORANGES = 5;

const isFriend = (value: unknown): value is Friend => (FRIENDS as readonly unknown[]).includes(value);

/** O bicho de um numero de amigo do nucleo (ver `Cell.friend`); null para capivara sem amigo ou numero desconhecido. */
export function friendByNumber(n: number | null | undefined): Friend | null {
  return typeof n === 'number' ? (FRIENDS[n] ?? null) : null;
}

/**
 * Le o album guardado no aparelho: os amigos na ordem em que foram coletados.
 * Sem nada guardado, ou com texto que nao se entende, o album esta vazio; nomes desconhecidos e repetidos saem.
 */
export function parseAlbum(text: string | null): Friend[] {
  if (text === null) return [];
  try {
    const list: unknown = JSON.parse(text);
    if (!Array.isArray(list)) return [];
    const out: Friend[] = [];
    for (const item of list) if (isFriend(item) && !out.includes(item)) out.push(item);
    return out;
  } catch {
    return [];
  }
}

/**
 * Coleta um amigo. O novo entra no fim do album; o repetido nao muda o album (ele vira `REPEAT_ORANGES` laranjinhas,
 * que quem chama soma). Devolve sempre uma lista nova.
 */
export function collectFriend(album: readonly Friend[], friend: Friend): { album: Friend[]; isNew: boolean } {
  if (album.includes(friend)) return { album: album.slice(), isNew: false };
  return { album: [...album, friend], isNew: true };
}
