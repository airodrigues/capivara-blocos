import { canPlace, clearLines, createBoard, fitsAnywhere, fullLines, occupancy, place, type Board, type ClearedCell, type Lines } from './board';
import { shapeById } from './pieces';
import { createRng, type Rng } from './rng';
import { EMPTY_BOARD_BONUS, moveScore, nextCombo } from './scoring';
import { nextTray, type Piece } from './spawner';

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
}

export interface MoveResult {
  placed: PlacedCell[];
  lines: Lines;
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
}

/** Uma partida do modo Classico. Nao depende de tela: so de semente e jogadas. */
export class Game {
  readonly seed: number;
  board: Board = createBoard();
  tray: (Piece | null)[] = [];
  score = 0;
  combo = 0;
  dry = 0;
  oranges = 0;
  trayNumber = 1;
  over = false;
  moves: Move[] = [];
  private rng: Rng;

  constructor(seed: number) {
    this.seed = seed;
    this.rng = createRng(seed);
    this.tray = nextTray(this.board, this.rng, this.trayNumber);
  }

  static restore(s: GameSnapshot): Game {
    const g = new Game(s.seed);
    g.rng = createRng(s.rngState);
    // partida salva antes de existirem os visuais nao traz o campo: as capivaras dela ficam sem acessorio
    g.board = s.board.map((row) => row.map((c) => (c ? { tone: c.tone, orange: c.orange, visual: c.visual ?? null } : null)));
    g.tray = s.tray.map((p) => {
      if (!p) return null;
      // a forma vale pelo `id`: o resto dela vem da lista de formas, nao do que foi salvo
      const shape = shapeById(p.shape.id);
      return { shape, tone: p.tone, oranges: p.oranges.slice(), visuals: shape.cells.map((_, i) => p.visuals?.[i] ?? null) };
    });
    g.score = s.score;
    g.combo = s.combo;
    g.dry = s.dry;
    g.oranges = s.oranges;
    g.trayNumber = s.trayNumber;
    g.over = s.over;
    g.moves = s.moves.map((m) => ({ ...m }));
    return g;
  }

  snapshot(): GameSnapshot {
    return {
      seed: this.seed,
      rngState: this.rng.state(),
      board: this.board.map((row) => row.map((c) => (c ? { ...c } : null))),
      tray: this.tray.map((p) => (p ? { shape: p.shape, tone: p.tone, oranges: p.oranges.slice(), visuals: p.visuals.slice() } : null)),
      score: this.score,
      combo: this.combo,
      dry: this.dry,
      oranges: this.oranges,
      trayNumber: this.trayNumber,
      over: this.over,
      moves: this.moves.map((m) => ({ ...m })),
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

    const placedBoard = place(this.board, piece.shape, col, row, piece.tone, piece.oranges, piece.visuals);
    const placed = piece.shape.cells.map(([dx, dy], i) => ({
      col: col + dx,
      row: row + dy,
      tone: piece.tone,
      orange: piece.oranges[i] === true,
      visual: piece.visuals[i] ?? null,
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
      this.tray = nextTray(this.board, this.rng, this.trayNumber);
    }
    this.over = !this.tray.some((p) => p !== null && fitsAnywhere(this.board, p.shape));

    return { placed, lines, cleared, scoreGained, orangesGained, combo: this.combo, emptyBoardBonus, newTray, over: this.over };
  }
}

/** Refaz uma partida a partir da semente e da lista de jogadas. E o que o servidor vai usar para conferir placar. */
export function replay(seed: number, moves: Move[]): Game {
  const game = new Game(seed);
  moves.forEach((m, i) => {
    if (game.play(m.tray, m.col, m.row) === null) throw new Error(`Jogada ${i} invalida na reexecucao`);
  });
  return game;
}
