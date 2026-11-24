import { canPlace, clearArea, clearLines, createBoard, fitsAnywhere, fullLines, fullestLines, occupancy, place, showerArea, type Board, type ClearedCell, type Lines } from './board';
import { shapeById } from './pieces';
import { createRng, type Rng } from './rng';
import { EMPTY_BOARD_BONUS, moveScore, nextCombo } from './scoring';
import { DEFAULT_SPAWN_RULES, FRIEND_COUNT, dailyTray, fittingTray, friendForTray, nextTray, trayFitsInSomeOrder, type Piece, type SpawnRules } from './spawner';

/** Quantas fileiras ou colunas o reviver limpa: as mais cheias. */
export const REVIVE_LINES = 2;

/**
 * O modo da partida. No Classico o gerador olha o tabuleiro e as ajudas valem; no Banho do Dia as bandejas sao as
 * mesmas para todo mundo (ver `dailyTray`) e nao ha ajuda.
 */
export type GameMode = 'classico' | 'banho';

export interface Move {
  /** Posicao da peca na bandeja: 0, 1 ou 2. */
  tray: number;
  col: number;
  row: number;
}

export interface PlacedCell {
  col: number;
  row: number;
  tone: number;
  orange: boolean;
  visual: number | null;
  friend: number | null;
}

/** O amigo guardado numa partida salva: so vale um numero de amigo que existe; o resto vira null. */
function savedFriend(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < FRIEND_COUNT ? value : null;
}

export interface MoveResult {
  placed: PlacedCell[];
  lines: Lines;
  /** As capivaras que sairam. As que levavam amigo trazem o numero dele em `friend`: e a coleta. */
  cleared: ClearedCell[];
  scoreGained: number;
  orangesGained: number;
  /** Combo depois desta jogada. */
  combo: number;
  emptyBoardBonus: boolean;
  /** Verdadeiro quando a jogada usou a ultima peca e uma bandeja nova chegou. */
  newTray: boolean;
  over: boolean;
}

/**
 * O que uma ajuda tirou do tabuleiro. Ajuda nao da pontos nem mexe no combo; as laranjas das capivaras que sairam
 * sao coletadas, e as que levavam amigo trazem o numero dele em `friend`, como na limpeza de uma jogada.
 * `lines` sao as fileiras e colunas que a ajuda limpou; a chuveirada limpa uma area, e as traz vazias.
 */
export interface HelpResult {
  lines: Lines;
  cleared: ClearedCell[];
  orangesGained: number;
}

export interface GameSnapshot {
  seed: number;
  rngState: number;
  board: Board;
  tray: (Piece | null)[];
  score: number;
  combo: number;
  dry: number;
  oranges: number;
  trayNumber: number;
  over: boolean;
  moves: Move[];
  /** O reviver ja foi usado nesta partida. Partida salva antes de existirem as ajudas nao traz o campo. */
  revived?: boolean;
  /** O modo. Partida salva antes de existir o Banho do Dia nao traz o campo: e do Classico. */
  mode?: GameMode;
}

/** Uma partida, do Classico ou do Banho do Dia. Nao depende de tela: so de semente, modo e jogadas. */
export class Game {
  readonly seed: number;
  readonly mode: GameMode;
  board: Board = createBoard();
  tray: (Piece | null)[] = [];
  score = 0;
  combo = 0;
  dry = 0;
  oranges = 0;
  trayNumber = 1;
  over = false;
  moves: Move[] = [];
  /** O reviver vale 1 vez por partida. */
  revived = false;
  private rng: Rng;
  /** As regras do gerador do Classico. O jogo usa sempre as padrao; so o robo de economia passa outras. */
  private readonly rules: SpawnRules;

  constructor(seed: number, mode: GameMode = 'classico', rules: SpawnRules = DEFAULT_SPAWN_RULES) {
    this.seed = seed;
    this.mode = mode;
    this.rules = rules;
    this.rng = createRng(seed);
    this.tray = this.drawTray();
  }

  /** A bandeja nova: no Banho, a da agenda do dia; no Classico, a do gerador, que olha o tabuleiro. */
  private drawTray(): Piece[] {
    if (this.mode === 'banho') return dailyTray(this.seed, this.trayNumber);
    return nextTray(this.board, this.rng, this.trayNumber, friendForTray(this.seed, this.trayNumber), this.rules);
  }

  static restore(s: GameSnapshot): Game {
    const g = new Game(s.seed, s.mode === 'banho' ? 'banho' : 'classico');
    g.rng = createRng(s.rngState);
    // partida salva antes de existirem os visuais e os amigos nao traz os campos: as capivaras dela ficam sem nada
    g.board = s.board.map((row) =>
      row.map((c) => (c ? { tone: c.tone, orange: c.orange, visual: c.visual ?? null, friend: savedFriend(c.friend) } : null)),
    );
    g.tray = s.tray.map((p) => {
      if (!p) return null;
      // a forma vale pelo `id`: o resto dela vem da lista de formas, nao do que foi salvo
      const shape = shapeById(p.shape.id);
      return {
        shape,
        tone: p.tone,
        oranges: p.oranges.slice(),
        visuals: shape.cells.map((_, i) => p.visuals?.[i] ?? null),
        friends: shape.cells.map((_, i) => savedFriend(p.friends?.[i])),
      };
    });
    g.score = s.score;
    g.combo = s.combo;
    g.dry = s.dry;
    g.oranges = s.oranges;
    g.trayNumber = s.trayNumber;
    g.over = s.over;
    g.moves = s.moves.map((m) => ({ ...m }));
    g.revived = s.revived === true;
    return g;
  }

  snapshot(): GameSnapshot {
    return {
      seed: this.seed,
      rngState: this.rng.state(),
      board: this.board.map((row) => row.map((c) => (c ? { ...c } : null))),
      tray: this.tray.map((p) => (p ? { shape: p.shape, tone: p.tone, oranges: p.oranges.slice(), visuals: p.visuals.slice(), friends: p.friends.slice() } : null)),
      score: this.score,
      combo: this.combo,
      dry: this.dry,
      oranges: this.oranges,
      trayNumber: this.trayNumber,
      over: this.over,
      moves: this.moves.map((m) => ({ ...m })),
      revived: this.revived,
      mode: this.mode,
    };
  }

  canPlay(trayIndex: number, col: number, row: number): boolean {
    const piece = this.tray[trayIndex];
    return !this.over && !!piece && canPlace(this.board, piece.shape, col, row);
  }

  /** Encaixa a peca da bandeja em (col, row). Devolve null, sem mudar nada, se a jogada nao for valida. */
  play(trayIndex: number, col: number, row: number): MoveResult | null {
    if (!this.canPlay(trayIndex, col, row)) return null;
    const piece = this.tray[trayIndex]!;

    const placedBoard = place(this.board, piece.shape, col, row, piece.tone, piece.oranges, piece.visuals, piece.friends);
    const placed = piece.shape.cells.map(([dx, dy], i) => ({
      col: col + dx,
      row: row + dy,
      tone: piece.tone,
      orange: piece.oranges[i] === true,
      visual: piece.visuals[i] ?? null,
      friend: piece.friends[i] ?? null,
    }));
    const lines = fullLines(placedBoard);
    const lineCount = lines.rows.length + lines.cols.length;
    const { board, cleared } = lineCount > 0 ? clearLines(placedBoard, lines) : { board: placedBoard, cleared: [] };

    const comboState = nextCombo({ combo: this.combo, dry: this.dry }, lineCount);
    const emptyBoardBonus = lineCount > 0 && occupancy(board) === 0;
    const scoreGained = moveScore(piece.shape.size, lineCount, comboState.combo) + (emptyBoardBonus ? EMPTY_BOARD_BONUS : 0);
    const orangesGained = cleared.filter((c) => c.orange).length;

    this.board = board;
    this.combo = comboState.combo;
    this.dry = comboState.dry;
    this.score += scoreGained;
    this.oranges += orangesGained;
    this.tray[trayIndex] = null;
    this.moves.push({ tray: trayIndex, col, row });

    const newTray = this.tray.every((p) => p === null);
    if (newTray) {
      this.trayNumber += 1;
      this.tray = this.drawTray();
    }
    this.over = !this.tray.some((p) => p !== null && fitsAnywhere(this.board, p.shape));

    return { placed, lines, cleared, scoreGained, orangesGained, combo: this.combo, emptyBoardBonus, newTray, over: this.over };
  }

  // ---------- ajudas (so no Classico: no Banho do Dia todas dizem que nao podem) ----------
  // As ajudas mudam o tabuleiro e a bandeja sem ser jogada: ficam guardadas na partida salva (`snapshot`), com o
  // gerador de onde parou, mas nao entram em `moves`. `replay` ainda nao refaz uma partida que usou ajuda.

  /** Tres pecas de 1 casa cabem em `board`: e o minimo que a bandeja das ajudas consegue garantir. */
  private static fitsThree(board: Board): boolean {
    const one = shapeById('um');
    return trayFitsInSomeOrder(board, [one, one, one]);
  }

  /** Troca a bandeja pela das ajudas, levando para ela os amigos que estavam na que sai. */
  private drawHelpTray(): void {
    const riders = this.tray.flatMap((p) => (p ? p.friends.filter((f): f is number => f !== null) : []));
    this.tray = fittingTray(this.board, this.rng, riders);
    this.over = !this.tray.some((p) => p !== null && fitsAnywhere(this.board, p.shape));
  }

  /** A troca de bandeja pode ser usada: a partida esta em andamento e da para garantir 3 pecas que cabem. */
  canSwapTray(): boolean {
    return this.mode === 'classico' && !this.over && Game.fitsThree(this.board);
  }

  /**
   * Ajuda "troca de bandeja": a bandeja inteira (as pecas que sobraram e as vagas ja usadas) da lugar a 3 pecas
   * novas que cabem. Nao conta como bandeja nova da partida: `trayNumber` e a agenda dos amigos ficam como estavam.
   * Devolve falso, sem mudar nada, se nao puder ser usada.
   */
  swapTray(): boolean {
    if (!this.canSwapTray()) return false;
    this.drawHelpTray();
    return true;
  }

  /** O tabuleiro depois de limpar as fileiras ou colunas mais cheias, que e o que o reviver faz. */
  private revivedBoard(): { lines: Lines; board: Board; cleared: ClearedCell[] } {
    const lines = fullestLines(this.board, REVIVE_LINES);
    return { lines, ...clearLines(this.board, lines) };
  }

  /**
   * O reviver pode ser oferecido: a partida acabou, ele ainda nao foi usado nela e, limpas as mais cheias, da para
   * garantir 3 pecas que cabem. O jogo confere isto antes de oferecer; se nao puder garantir, nao oferece.
   */
  canRevive(): boolean {
    return this.mode === 'classico' && this.over && !this.revived && Game.fitsThree(this.revivedBoard().board);
  }

  /**
   * Ajuda "reviver", 1 vez por partida: limpa as 2 fileiras ou colunas mais cheias e troca a bandeja por 3 pecas
   * que cabem; a partida continua. Devolve null, sem mudar nada, se nao puder ser usado.
   */
  revive(): HelpResult | null {
    if (!this.canRevive()) return null;
    const { lines, board, cleared } = this.revivedBoard();
    const orangesGained = cleared.filter((c) => c.orange).length;
    this.board = board;
    this.oranges += orangesGained;
    this.revived = true;
    this.drawHelpTray();
    return { lines, cleared, orangesGained };
  }

  /** O que a chuveirada tiraria com o toque na casa (col, row); null se a casa nao existe. */
  private showered(col: number, row: number): { board: Board; cleared: ClearedCell[] } | null {
    const area = showerArea(col, row);
    return area ? clearArea(this.board, area) : null;
  }

  /** A chuveirada pode ser usada na casa (col, row): a partida esta em andamento e ha capivara na area dela. */
  canShower(col: number, row: number): boolean {
    return this.mode === 'classico' && !this.over && (this.showered(col, row)?.cleared.length ?? 0) > 0;
  }

  /**
   * Ajuda "chuveirada": as capivaras da area 3x3 em volta da casa tocada saem do tabuleiro (ver `showerArea`). Nao
   * e jogada: nao da pontos, nao mexe no combo nem na contagem de jogadas secas, nao troca a bandeja e nao sorteia
   * nada. Nao tem limite por partida. Devolve null, sem mudar nada, se nao puder ser usada (partida acabada, casa que
   * nao existe ou area sem capivara).
   */
  shower(col: number, row: number): HelpResult | null {
    if (!this.canShower(col, row)) return null;
    const { board, cleared } = this.showered(col, row)!;
    const orangesGained = cleared.filter((c) => c.orange).length;
    this.board = board;
    this.oranges += orangesGained;
    return { lines: { rows: [], cols: [] }, cleared, orangesGained };
  }

  /**
   * Soma laranjinhas que nao vem do tabuleiro (o amigo repetido, que so a interface sabe que e repetido).
   * Ficam guardadas com a partida, mas `replay` nao as refaz: elas nao saem de semente e jogadas.
   */
  grantOranges(amount: number): void {
    if (Number.isInteger(amount) && amount > 0) this.oranges += amount;
  }
}

/** Refaz uma partida a partir da semente, do modo e da lista de jogadas. E o que o servidor vai usar para conferir placar. */
export function replay(seed: number, moves: Move[], mode: GameMode = 'classico'): Game {
  const game = new Game(seed, mode);
  moves.forEach((m, i) => {
    if (game.play(m.tray, m.col, m.row) === null) throw new Error(`Jogada ${i} invalida na reexecucao`);
  });
  return game;
}
