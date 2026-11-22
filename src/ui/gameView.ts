import { Container, Graphics, Rectangle, Sprite, Text, type FederatedPointerEvent } from 'pixi.js';
import { Game, SIZE, fullLines, occupancy, place, type GameSnapshot, type MoveResult, type Piece } from '../core';
import type { Textures } from './assets';
import { CapyTile } from './capyTile';
import {
  BOARD_FRAME, CELL, COLORS, DRAG_LIFT, GRID_X, GRID_Y, H, ORANGE_COUNTER, RECORD_POS, RESTART_BUTTON, SCORE_POS, STEP,
  TRAY, TRAY_CENTERS, TRAY_SCALE, W, cellX, cellY, type Pose,
} from './layout';
import { Tweens, ease } from './tween';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SAVE_KEY = 'capivara-blocos.partida';
const RECORD_KEY = 'capivara-blocos.recorde';
const SLEEP_AFTER_MS = 20000;
const SCARED_OCCUPANCY = 0.75;
/** Maior lado, em pontos, que uma peca pode ter na bandeja. */
const TRAY_SLOT = 112;

function label(text: string, size: number, color: number, weight: '400' | '600' | '700' = '600'): Text {
  const t = new Text({ text, style: { fontFamily: FONT, fontSize: size, fill: color, fontWeight: weight } });
  t.resolution = 3;
  t.anchor.set(0.5);
  // texto nunca recebe toque: sem isso ele taparia o botao que fica atras dele
  t.eventMode = 'none';
  return t;
}

const fmt = (n: number) => Math.round(n).toLocaleString('pt-BR');

function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function storageSet(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* sem armazenamento: o jogo segue sem salvar */
  }
}

/** Uma peca desenhada como grupo de capivaras; o pivo fica no centro para escalar na bandeja. */
class PieceView extends Container {
  readonly tiles: CapyTile[] = [];
  readonly pxW: number;
  readonly pxH: number;
  readonly trayScale: number;

  constructor(readonly piece: Piece, tex: Textures) {
    super();
    piece.shape.cells.forEach(([dx, dy], i) => {
      const tile = new CapyTile(tex, true);
      tile.setLook(piece.tone, piece.oranges[i] === true);
      tile.position.set(dx * STEP, dy * STEP);
      this.tiles.push(tile);
      this.addChild(tile);
    });
    this.pxW = (piece.shape.width - 1) * STEP + CELL;
    this.pxH = (piece.shape.height - 1) * STEP + CELL;
    this.pivot.set(this.pxW / 2, this.pxH / 2);
    // pecas de 4 e 5 de comprimento encolhem um pouco mais para caber no espaco da bandeja
    this.trayScale = Math.min(TRAY_SCALE, TRAY_SLOT / Math.max(this.pxW, this.pxH));
  }
}

interface Drag {
  index: number;
  view: PieceView;
  col: number;
  row: number;
  valid: boolean;
}

export class GameView {
  readonly root = new Container();
  game: Game;
  private tweens = new Tweens();
  private time = 0;
  private idle = 0;
  private sleeping = false;
  private record = 0;
  private shownScore = 0;

  private boardLayer = new Container();
  private ghost = new Graphics();
  private trayLayer = new Container();
  private fxLayer = new Container();
  private dragLayer = new Container();
  private overlay = new Container();

  private tiles: CapyTile[][] = [];
  private trayViews: (PieceView | null)[] = [null, null, null];
  private drag: Drag | null = null;

  private scoreText = label('0', 40, COLORS.ink, '700');
  private recordText = label('', 14, COLORS.inkSoft);
  private orangeText = label('0', 16, COLORS.ink, '700');
  private comboText = label('', 16, COLORS.orange, '700');

  constructor(private tex: Textures, stage: Container) {
    this.record = Number(storageGet(RECORD_KEY) ?? 0) || 0;
    this.game = this.loadOrNew();
    this.shownScore = this.game.score;

    this.buildBackground();
    this.buildBoard();
    this.buildHud();
    this.buildTrayZones();
    // camadas so de desenho nao participam do toque; sem isso uma capivara taparia a zona de arrastar atras dela
    for (const layer of [this.boardLayer, this.ghost, this.trayLayer, this.fxLayer, this.dragLayer]) layer.eventMode = 'none';
    this.root.addChild(this.boardLayer, this.ghost, this.trayLayer, this.fxLayer, this.dragLayer, this.overlay);
    stage.addChild(this.root);

    stage.eventMode = 'static';
    stage.on('pointermove', (e) => this.onMove(e));
    stage.on('pointerup', () => this.onUp());
    stage.on('pointerupoutside', () => this.onUp());
    stage.on('pointerdown', () => this.wake());

    this.syncBoard();
    this.fillTray(false);
    this.refreshHud();
    if (this.game.over) this.showGameOver();
  }

  // ---------- montagem da tela ----------

  private loadOrNew(): Game {
    const saved = storageGet(SAVE_KEY);
    if (saved) {
      try {
        const g = Game.restore(JSON.parse(saved) as GameSnapshot);
        if (!g.over) return g;
      } catch {
        /* partida salva invalida: comeca outra */
      }
    }
    return new Game((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
  }

  private buildBackground(): void {
    const bg = new Graphics();
    bg.rect(0, 0, W, H).fill(COLORS.background);
    bg.roundRect(BOARD_FRAME.x, BOARD_FRAME.y, BOARD_FRAME.w, BOARD_FRAME.h, BOARD_FRAME.r).fill(COLORS.stone);
    bg.roundRect(TRAY.x, TRAY.y, TRAY.w, TRAY.h, 16).fill(COLORS.tray);
    this.root.addChild(bg);
  }

  private buildBoard(): void {
    for (let r = 0; r < SIZE; r++) {
      const row: CapyTile[] = [];
      for (let c = 0; c < SIZE; c++) {
        const water = new Sprite(this.tex['agua_celula']);
        water.scale.set(CELL / 300);
        water.position.set(cellX(c), cellY(r));
        this.boardLayer.addChild(water);
        const tile = new CapyTile(this.tex, false);
        tile.position.set(cellX(c), cellY(r));
        tile.visible = false;
        row.push(tile);
      }
      this.tiles.push(row);
    }
    // as capivaras entram depois de toda a agua, para nenhuma ficar atras da celula vizinha
    for (const row of this.tiles) for (const tile of row) this.boardLayer.addChild(tile);
  }

  private buildHud(): void {
    this.scoreText.position.set(SCORE_POS.x, SCORE_POS.y);
    this.recordText.position.set(RECORD_POS.x, RECORD_POS.y);
    this.comboText.position.set(SCORE_POS.x, RECORD_POS.y + 28);
    this.comboText.alpha = 0;

    const pill = new Graphics();
    pill.roundRect(ORANGE_COUNTER.x, ORANGE_COUNTER.y, ORANGE_COUNTER.w, ORANGE_COUNTER.h, 16).fill(COLORS.white);
    pill.circle(ORANGE_COUNTER.x + 18, ORANGE_COUNTER.y + 16, 9).fill(COLORS.orange);
    pill.ellipse(ORANGE_COUNTER.x + 23, ORANGE_COUNTER.y + 8, 4, 2).fill(0x5e9e3a);
    pill.eventMode = 'none';
    this.orangeText.position.set(ORANGE_COUNTER.x + 50, ORANGE_COUNTER.y + 16);

    const restart = new Graphics();
    restart.roundRect(RESTART_BUTTON.x, RESTART_BUTTON.y, RESTART_BUTTON.w, RESTART_BUTTON.h, 10).fill(COLORS.white);
    restart.eventMode = 'static';
    restart.cursor = 'pointer';
    restart.hitArea = new Rectangle(RESTART_BUTTON.x - 6, RESTART_BUTTON.y - 6, RESTART_BUTTON.w + 12, RESTART_BUTTON.h + 12);
    restart.on('pointertap', () => this.newGame());
    const restartIcon = label('↻', 20, COLORS.ink, '700');
    restartIcon.position.set(RESTART_BUTTON.x + RESTART_BUTTON.w / 2, RESTART_BUTTON.y + RESTART_BUTTON.h / 2);

    this.root.addChild(this.scoreText, this.recordText, this.comboText, pill, this.orangeText, restart, restartIcon);
  }

  private buildTrayZones(): void {
    TRAY_CENTERS.forEach(([x, y], i) => {
      const zone = new Graphics();
      zone.rect(x - 60, y - 68, 120, 136).fill({ color: COLORS.white, alpha: 0.001 });
      zone.eventMode = 'static';
      zone.cursor = 'grab';
      zone.on('pointerdown', (e: FederatedPointerEvent) => this.startDrag(i, e));
      this.root.addChild(zone);
    });
  }

  // ---------- estado -> tela ----------

  private currentPose(): Pose {
    if (this.sleeping) return 'dormindo';
    return occupancy(this.game.board) > SCARED_OCCUPANCY ? 'susto' : 'parada';
  }

  private syncBoard(): void {
    const pose = this.currentPose();
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const cell = this.game.board[r][c];
        const tile = this.tiles[r][c];
        tile.visible = cell !== null;
        if (cell) {
          tile.setLook(cell.tone, cell.orange);
          tile.setPose(pose);
        }
      }
    }
  }

  private fillTray(animate: boolean): void {
    this.game.tray.forEach((piece, i) => {
      this.trayViews[i]?.destroy({ children: true });
      this.trayViews[i] = null;
      if (!piece) return;
      const view = new PieceView(piece, this.tex);
      view.position.set(...TRAY_CENTERS[i]);
      view.scale.set(animate ? 0 : view.trayScale);
      this.trayLayer.addChild(view);
      this.trayViews[i] = view;
      if (animate) this.tweens.add(260, (p) => view.scale.set(view.trayScale * ease.backOut(p)), { delay: 120 + i * 70 });
    });
  }

  private refreshHud(): void {
    this.orangeText.text = fmt(this.game.oranges);
    this.recordText.text = `Recorde ${fmt(Math.max(this.record, this.game.score))}`;
  }

  private save(): void {
    storageSet(SAVE_KEY, this.game.over ? null : JSON.stringify(this.game.snapshot()));
    if (this.game.score > this.record) {
      this.record = this.game.score;
      storageSet(RECORD_KEY, String(this.record));
    }
  }

  // ---------- arrastar e soltar ----------

  private wake(): void {
    this.idle = 0;
    if (this.sleeping) {
      this.sleeping = false;
      this.syncBoard();
    }
  }

  private startDrag(index: number, e: FederatedPointerEvent): void {
    const view = this.trayViews[index];
    if (!view || this.drag || this.game.over) return;
    this.wake();
    this.drag = { index, view, col: -1, row: -1, valid: false };
    this.dragLayer.addChild(view);
    this.tweens.add(90, (p) => view.scale.set(view.trayScale + (1 - view.trayScale) * ease.out(p)));
    this.onMove(e);
  }

  private onMove(e: FederatedPointerEvent): void {
    const d = this.drag;
    if (!d) return;
    const p = this.root.toLocal(e.global);
    const cx = p.x;
    const cy = p.y - DRAG_LIFT - d.view.pxH / 2;
    d.view.position.set(cx, cy);
    d.col = Math.round((cx - d.view.pxW / 2 - GRID_X) / STEP);
    d.row = Math.round((cy - d.view.pxH / 2 - GRID_Y) / STEP);
    d.valid = this.game.canPlay(d.index, d.col, d.row);
    this.drawGhost();
  }

  /** Mostra onde a peca vai cair e acende a fileira que vai fechar. */
  private drawGhost(): void {
    const g = this.ghost;
    g.clear();
    const d = this.drag;
    if (!d || !d.valid) return;
    const shape = d.view.piece.shape;
    const after = place(this.game.board, shape, d.col, d.row, 0, []);
    const lines = fullLines(after);
    for (const r of lines.rows) g.roundRect(GRID_X - 2, cellY(r) - 2, STEP * SIZE + 2, CELL + 4, 8).fill({ color: 0xfff3b0, alpha: 0.55 });
    for (const c of lines.cols) g.roundRect(cellX(c) - 2, GRID_Y - 2, CELL + 4, STEP * SIZE + 2, 8).fill({ color: 0xfff3b0, alpha: 0.55 });
    for (const [dx, dy] of shape.cells) g.roundRect(cellX(d.col + dx), cellY(d.row + dy), CELL, CELL, 6).fill({ color: COLORS.white, alpha: 0.5 });
  }

  private onUp(): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this.ghost.clear();
    const result = d.valid ? this.game.play(d.index, d.col, d.row) : null;
    if (!result) {
      const [tx, ty] = TRAY_CENTERS[d.index];
      const { x, y } = d.view.position;
      const s0 = d.view.scale.x;
      this.trayLayer.addChild(d.view);
      this.tweens.add(160, (p) => {
        const k = ease.out(p);
        d.view.position.set(x + (tx - x) * k, y + (ty - y) * k);
        d.view.scale.set(s0 + (d.view.trayScale - s0) * k);
      });
      return;
    }
    const center = { x: cellX(d.col) + d.view.pxW / 2, y: cellY(d.row) + d.view.pxH / 2 };
    d.view.destroy({ children: true });
    this.trayViews[d.index] = null;
    this.applyResult(result, center);
  }

  // ---------- resultado da jogada ----------

  private applyResult(result: MoveResult, center: { x: number; y: number }): void {
    this.syncBoard();

    // capivaras recem-encaixadas amassam ao cair na agua
    for (const cell of result.placed) {
      const tile = this.tiles[cell.row][cell.col];
      if (!tile.visible) continue;
      this.tweens.add(120, (p) => tile.body.scale.set(1 + 0.08 * (1 - p), 0.85 + 0.15 * ease.out(p)), { done: () => tile.body.scale.set(1) });
      this.splash(cellX(cell.col) + CELL / 2, cellY(cell.row) + CELL - 6, 2);
    }

    // capivaras limpas relaxam, sobem e somem
    result.cleared.forEach((cell, i) => {
      const fx = new CapyTile(this.tex, false);
      fx.setLook(cell.tone, cell.orange);
      fx.setPose('relax');
      fx.position.set(cellX(cell.col), cellY(cell.row));
      this.fxLayer.addChild(fx);
      const delay = 300 + i * 12;
      this.tweens.after(delay, () => this.splash(cellX(cell.col) + CELL / 2, cellY(cell.row) + CELL / 2, 6));
      this.tweens.add(250, (p) => {
        fx.y = cellY(cell.row) - 8 * ease.out(p);
        fx.alpha = 1 - p;
      }, { delay, done: () => fx.destroy({ children: true }) });
      if (cell.orange) this.flyOrange(cellX(cell.col) + CELL / 2, cellY(cell.row) + 8, delay);
    });

    this.popup(`+${fmt(result.scoreGained)}`, center.x, center.y, result.lines.rows.length + result.lines.cols.length > 0 ? 22 : 16);
    if (result.combo >= 2 && result.cleared.length > 0) this.showCombo(`Combo ×${result.combo}`);
    if (result.emptyBoardBonus) this.showCombo('Banho vazio! +1.000');

    if (result.newTray) this.fillTray(true);
    this.save();
    this.refreshHud();
    if (result.over) this.tweens.after(900, () => this.showGameOver());
  }

  private splash(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const drop = new Graphics();
      drop.circle(0, 0, 1.5 + Math.random() * 2).fill({ color: COLORS.white, alpha: 0.9 });
      drop.position.set(x, y);
      this.fxLayer.addChild(drop);
      const angle = Math.random() * Math.PI * 2;
      const dist = 8 + Math.random() * 14;
      this.tweens.add(400, (p) => {
        drop.position.set(x + Math.cos(angle) * dist * ease.out(p), y + Math.sin(angle) * dist * ease.out(p) - 6 * p);
        drop.alpha = 1 - p;
      }, { done: () => drop.destroy() });
    }
  }

  private flyOrange(x: number, y: number, delay: number): void {
    const o = new Graphics();
    o.circle(0, 0, 6).fill(COLORS.orange);
    o.position.set(x, y);
    o.visible = false;
    this.fxLayer.addChild(o);
    const tx = ORANGE_COUNTER.x + 18;
    const ty = ORANGE_COUNTER.y + 16;
    this.tweens.add(520, (p) => {
      o.visible = true;
      const k = ease.in(p);
      o.position.set(x + (tx - x) * k, y + (ty - y) * k - 30 * Math.sin(Math.PI * p));
    }, {
      delay,
      done: () => {
        o.destroy();
        this.tweens.add(180, (p) => this.orangeText.scale.set(1 + 0.35 * Math.sin(Math.PI * p)));
      },
    });
  }

  private popup(text: string, x: number, y: number, size: number): void {
    const t = label(text, size, COLORS.ink, '700');
    t.position.set(Math.min(W - 40, Math.max(40, x)), y);
    this.fxLayer.addChild(t);
    this.tweens.add(700, (p) => {
      t.y = y - 34 * ease.out(p);
      t.alpha = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
    }, { done: () => t.destroy() });
  }

  private showCombo(text: string): void {
    this.comboText.text = text;
    this.tweens.add(1300, (p) => {
      this.comboText.alpha = p < 0.75 ? 1 : 1 - (p - 0.75) / 0.25;
      this.comboText.scale.set(1 + 0.25 * Math.max(0, 1 - p * 5));
    });
  }

  // ---------- fim de partida ----------

  private showGameOver(): void {
    this.overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
    const dim = new Graphics();
    dim.rect(0, 0, W, H).fill({ color: 0x1d2a30, alpha: 0.6 });
    dim.eventMode = 'static';
    const panel = new Graphics();
    panel.roundRect(45, 300, 300, 240, 24).fill(COLORS.white);
    panel.eventMode = 'none';
    const title = label('Fim do banho', 24, COLORS.ink, '700');
    title.position.set(195, 345);
    const score = label(fmt(this.game.score), 44, COLORS.ink, '700');
    score.position.set(195, 400);
    const best = label(this.game.score >= this.record && this.game.score > 0 ? 'Novo recorde!' : `Recorde ${fmt(this.record)}`, 15, COLORS.inkSoft);
    best.position.set(195, 440);
    const button = new Graphics();
    button.roundRect(95, 468, 200, 48, 24).fill(COLORS.orange);
    button.eventMode = 'static';
    button.cursor = 'pointer';
    button.on('pointertap', () => this.newGame());
    const buttonText = label('Jogar de novo', 18, COLORS.white, '700');
    buttonText.position.set(195, 492);
    this.overlay.addChild(dim, panel, title, score, best, button, buttonText);
    this.overlay.alpha = 0;
    this.tweens.add(220, (p) => (this.overlay.alpha = p));
  }

  newGame(): void {
    this.overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.game = new Game((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
    this.shownScore = 0;
    this.drag = null;
    this.ghost.clear();
    for (const view of this.trayViews) if (view && !view.destroyed) view.destroy({ children: true });
    this.trayViews = [null, null, null];
    this.syncBoard();
    this.fillTray(true);
    this.save();
    this.refreshHud();
  }

  // ---------- relogio ----------

  tick(ms: number): void {
    this.time += ms;
    this.tweens.tick(ms);

    this.idle += ms;
    if (!this.sleeping && this.idle > SLEEP_AFTER_MS && !this.drag && !this.game.over) {
      this.sleeping = true;
      this.syncBoard();
    }

    for (const row of this.tiles) for (const tile of row) if (tile.visible) tile.animate(ms, this.time);
    for (const view of this.trayViews) if (view && !view.destroyed) for (const tile of view.tiles) tile.animate(ms, this.time);

    if (this.shownScore !== this.game.score) {
      const diff = this.game.score - this.shownScore;
      this.shownScore = Math.abs(diff) < 1 ? this.game.score : this.shownScore + diff * Math.min(1, ms / 120);
      this.scoreText.text = fmt(this.shownScore);
    } else if (this.scoreText.text !== fmt(this.game.score)) {
      this.scoreText.text = fmt(this.game.score);
    }
  }
}
