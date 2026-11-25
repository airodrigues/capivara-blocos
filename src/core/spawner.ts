import { SIZE, canPlace, clearLines, fitsAnywhere, fullLines, occupancy, place, type Board } from './board';
import { SHAPES, shapeById, type Shape } from './pieces';
import { createRng, type Rng } from './rng';

export interface Piece {
  shape: Shape;
  /** Tom de pelagem, de 0 a 3. */
  tone: number;
  /** Uma marca por celula, na ordem de `shape.cells`. */
  oranges: boolean[];
  /** A vaga do bando que cada capivara usa (de 0 a `VISUAL_SLOTS` - 1) ou null, na ordem de `shape.cells`. */
  visuals: (number | null)[];
  /** O amigo que pega carona em cada capivara (de 0 a `FRIEND_COUNT` - 1) ou null, na ordem de `shape.cells`. */
  friends: (number | null)[];
}

export const TONES = 4;
/** O plano dizia 1 em 8; o robo de economia mostrou renda demais e o dono aprovou 1 em 10 (2026-11-24). */
export const ORANGE_CHANCE = 1 / 10;
/** O bando tem ate 3 visuais (acessorios); cada capivara sorteada usa o de uma das vagas. */
export const VISUAL_SLOTS = 3;
/** Parte das capivaras sem laranja que nasce com um visual do bando. */
export const VISUAL_CHANCE = 1 / 3;
/** Os amigos que pegam carona nas capivaras. O nucleo so conhece o numero de cada um; os bichos ficam na interface. */
export const FRIEND_COUNT = 12;
/** O primeiro amigo da partida chega numa bandeja sorteada neste intervalo (as duas pontas valem). */
export const FIRST_FRIEND_TRAY = { min: 2, max: 6 };
/** Em partida longa, o amigo seguinte chega este tanto de bandejas depois do anterior (as duas pontas valem). */
export const FRIEND_GAP_TRAYS = { min: 12, max: 18 };
/** Mistura a semente da partida para a agenda dos amigos sair de uma sequencia propria. */
const FRIEND_SALT = 0x5bd1e995;
const SMALL_PIECE_MAX_CELLS = 3;

/**
 * As regras do gerador do Classico. O jogo usa sempre `DEFAULT_SPAWN_RULES`; o robo de economia passa outras para
 * comparar versoes do gerador sem mexer no jogo.
 */
export interface SpawnRules {
  /** Ate esta bandeja (inclusive) as 3 pecas cabem em alguma ordem; depois, pelo menos 1 cabe. */
  guaranteedTrays: number;
  /** Acima desta ocupacao do tabuleiro (de 0 a 1) as pecas de 1 a 3 celulas pesam `smallPieceWeight`. */
  crowdedOccupancy: number;
  /** O peso das pecas pequenas com o tabuleiro cheio (as outras pesam 1). */
  smallPieceWeight: number;
  /** A chance de a bandeja trazer uma peca que fecha fileira, quando isso e possivel. */
  lineCompleterChance: number;
}

/**
 * As regras do jogo. O plano dizia 10 bandejas, 60% e 25%; o robo de economia mostrou que, para quem perde em poucos
 * minutos, estes valores alongam a partida em cerca de um terco sem deixar nenhuma infinita, e o dono aprovou
 * (2026-11-24). Os valores do plano ficam em `PLAN_SPAWN_RULES`, para o robo comparar.
 */
export const DEFAULT_SPAWN_RULES: SpawnRules = Object.freeze({
  guaranteedTrays: 20,
  crowdedOccupancy: 0.5,
  smallPieceWeight: 2,
  lineCompleterChance: 0.4,
});

/** As regras do plano (v1.0), usadas ate o robo de economia. */
export const PLAN_SPAWN_RULES: SpawnRules = Object.freeze({
  guaranteedTrays: 10,
  crowdedOccupancy: 0.6,
  smallPieceWeight: 2,
  lineCompleterChance: 0.25,
});
const MAX_ATTEMPTS = 60;

const NO_ORANGES: boolean[] = [];

function placeAndClear(board: Board, shape: Shape, col: number, row: number): Board {
  const placed = place(board, shape, col, row, 0, NO_ORANGES);
  const lines = fullLines(placed);
  return lines.rows.length + lines.cols.length > 0 ? clearLines(placed, lines).board : placed;
}

/** Verdadeiro se existe uma ordem e posicoes em que todas as formas cabem, contando as limpezas no caminho. */
export function trayFitsInSomeOrder(board: Board, shapes: Shape[]): boolean {
  if (shapes.length === 0) return true;
  const tried = new Set<string>();
  for (let i = 0; i < shapes.length; i++) {
    const shape = shapes[i];
    if (tried.has(shape.id)) continue;
    tried.add(shape.id);
    const rest = shapes.filter((_, j) => j !== i);
    for (let r = 0; r <= SIZE - shape.height; r++) {
      for (let c = 0; c <= SIZE - shape.width; c++) {
        if (canPlace(board, shape, c, r) && trayFitsInSomeOrder(placeAndClear(board, shape, c, r), rest)) return true;
      }
    }
  }
  return false;
}

/** Peso da forma no sorteio: com as regras padrao, pecas de 1 a 3 celulas pesam o dobro com o tabuleiro acima de 50%. */
export function shapeWeight(shape: Shape, occ: number, rules: SpawnRules = DEFAULT_SPAWN_RULES): number {
  return shape.size <= SMALL_PIECE_MAX_CELLS && occ > rules.crowdedOccupancy ? rules.smallPieceWeight : 1;
}

/** Formas que, em alguma posicao, fecham pelo menos uma fileira ou coluna. */
export function lineCompleters(board: Board): Shape[] {
  return SHAPES.filter((shape) => {
    for (let r = 0; r <= SIZE - shape.height; r++) {
      for (let c = 0; c <= SIZE - shape.width; c++) {
        if (!canPlace(board, shape, c, r)) continue;
        const lines = fullLines(place(board, shape, c, r, 0, NO_ORANGES));
        if (lines.rows.length + lines.cols.length > 0) return true;
      }
    }
    return false;
  });
}

function pickShape(rng: Rng, occ: number, rules: SpawnRules = DEFAULT_SPAWN_RULES): Shape {
  const weights = SHAPES.map((s) => shapeWeight(s, occ, rules));
  let roll = rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < SHAPES.length; i++) {
    roll -= weights[i];
    if (roll < 0) return SHAPES[i];
  }
  return SHAPES[SHAPES.length - 1];
}

/**
 * O visual de uma capivara: quem carrega laranja nao usa (os dois ficam no topo da cabeca); das outras,
 * `VISUAL_CHANCE` usa o visual de uma vaga do bando, sorteada por capivara.
 */
export function pickVisual(orange: boolean, rng: Rng): number | null {
  if (orange || rng() >= VISUAL_CHANCE) return null;
  return Math.floor(rng() * VISUAL_SLOTS);
}

function makePiece(shape: Shape, rng: Rng): Piece {
  const tone = Math.floor(rng() * TONES);
  const oranges = shape.cells.map(() => rng() < ORANGE_CHANCE);
  const visuals = oranges.map((orange) => pickVisual(orange, rng));
  return { shape, tone, oranges, visuals, friends: shape.cells.map(() => null) };
}

/** Um amigo que chega numa bandeja: qual e (`friend`) e um sorteio de 0 a 1 (`pick`) que escolhe a capivara. */
export interface FriendRide {
  friend: number;
  pick: number;
}

/**
 * O amigo que chega na bandeja `trayNumber` da partida de semente `seed`, ou null (a maioria das bandejas).
 * Cerca de 1 por partida: o primeiro numa bandeja entre `FIRST_FRIEND_TRAY`, os seguintes a cada `FRIEND_GAP_TRAYS`.
 * A agenda sai de uma sequencia propria, tirada da semente: nao gasta o gerador das pecas (a mesma semente continua
 * dando as mesmas pecas de antes de existirem os amigos) nem pede estado guardado na partida.
 */
export function friendForTray(seed: number, trayNumber: number): FriendRide | null {
  const rng = createRng((seed ^ FRIEND_SALT) >>> 0);
  const within = (range: { min: number; max: number }) => range.min + Math.floor(rng() * (range.max - range.min + 1));
  let tray = within(FIRST_FRIEND_TRAY);
  while (tray <= trayNumber) {
    const ride = { friend: Math.floor(rng() * FRIEND_COUNT), pick: rng() };
    if (tray === trayNumber) return ride;
    tray += within(FRIEND_GAP_TRAYS);
  }
  return null;
}

/**
 * Poe o amigo numa capivara da bandeja. Ele ocupa o lugar do acessorio, entao a capivara dele fica sem visual; e
 * nunca vai para quem carrega laranja, para a moeda nao sumir. Se todas carregarem laranja, o amigo nao vem.
 */
export function seatFriend(pieces: Piece[], ride: FriendRide): void {
  // quem ja leva outro amigo tambem nao serve (so acontece na bandeja das ajudas, que herda os amigos da anterior)
  const seats = pieces.flatMap((piece) => piece.oranges.flatMap((orange, i) => (orange || piece.friends[i] !== null ? [] : [{ piece, i }])));
  if (seats.length === 0) return;
  const { piece, i } = seats[Math.min(seats.length - 1, Math.floor(ride.pick * seats.length))];
  piece.friends[i] = ride.friend;
  piece.visuals[i] = null;
}

/**
 * Sorteia a proxima bandeja de 3 pecas.
 * - Bandejas 1 a 20: as 3 cabem em alguma ordem.
 * - Da 21 em diante: pelo menos 1 cabe.
 * - Em 40% das bandejas, uma peca fecha uma fileira, quando isso e possivel.
 * - Com `ride`, uma capivara da bandeja traz esse amigo (ver `friendForTray`).
 * Os numeros acima sao os de `DEFAULT_SPAWN_RULES`; `rules` troca por outros (so o robo de economia faz isso).
 */
export function nextTray(
  board: Board,
  rng: Rng,
  trayNumber: number,
  ride: FriendRide | null = null,
  rules: SpawnRules = DEFAULT_SPAWN_RULES,
): Piece[] {
  const pieces = drawTray(board, rng, trayNumber, rules);
  if (ride) seatFriend(pieces, ride);
  return pieces;
}

/**
 * A bandeja das ajudas (troca de bandeja e reviver): 3 pecas que cabem as tres, em alguma ordem, contando as
 * limpezas no caminho. E a regra das primeiras bandejas da partida, valendo em qualquer altura dela.
 * `riders` sao os amigos que estavam na bandeja que sai: cada um passa para uma capivara da nova, para nao se perder.
 */
export function fittingTray(board: Board, rng: Rng, riders: readonly number[] = []): Piece[] {
  const pieces = drawTray(board, rng, 1);
  for (const friend of riders) seatFriend(pieces, { friend, pick: rng() });
  return pieces;
}

/** Mistura a semente do dia para as bandejas do Banho sairem de sequencias que nao se cruzam com as do Classico. */
const DAILY_SALT = 0x2c1b3c6d;

/** Um inteiro de 32 bits bem misturado (o final do murmur3): sementes vizinhas dao sequencias sem parentesco. */
function mix32(x: number): number {
  let h = x >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * A bandeja `trayNumber` do Banho do Dia de semente `seed`: a mesma para todo mundo, porque nao olha o tabuleiro.
 * Cada bandeja sai de um gerador proprio, tirado so da semente e do numero dela, entao o jeito de jogar nao muda as
 * pecas seguintes. Por isso o Banho nao tem as folgas do Classico (bandejas que sempre cabem no comeco, pecas
 * pequenas com o tabuleiro cheio, peca que fecha fileira): todas as formas pesam igual. O amigo vem da mesma agenda
 * do Classico (`friendForTray`), que tambem so depende da semente.
 */
export function dailyTray(seed: number, trayNumber: number): Piece[] {
  const rng = createRng(mix32((seed ^ DAILY_SALT) + Math.imul(trayNumber, 0x9e3779b9)));
  const pieces = [0, 1, 2].map(() => makePiece(pickShape(rng, 0), rng));
  const ride = friendForTray(seed, trayNumber);
  if (ride) seatFriend(pieces, ride);
  return pieces;
}

function drawTray(board: Board, rng: Rng, trayNumber: number, rules: SpawnRules = DEFAULT_SPAWN_RULES): Piece[] {
  const occ = occupancy(board);
  const completers = rng() < rules.lineCompleterChance ? lineCompleters(board) : [];
  const acceptable = (shapes: Shape[]) =>
    trayNumber <= rules.guaranteedTrays ? trayFitsInSomeOrder(board, shapes) : shapes.some((s) => fitsAnywhere(board, s));

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const shapes = [pickShape(rng, occ, rules), pickShape(rng, occ, rules), pickShape(rng, occ, rules)];
    if (completers.length > 0) {
      shapes[Math.floor(rng() * 3)] = completers[Math.floor(rng() * completers.length)];
    }
    if (acceptable(shapes)) return shapes.map((s) => makePiece(s, rng));
  }
  // Tabuleiro muito apertado: tres pecas de 1 celula sempre cabem, porque toda fileira tem ao menos 1 lugar livre.
  const one = shapeById('um');
  return [one, one, one].map((s) => makePiece(s, rng));
}
