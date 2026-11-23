import { Container, Graphics, Rectangle, Sprite, Text, type FederatedPointerEvent } from 'pixi.js';
import { Game, SIZE, TUTORIAL_MOVE, fullLines, occupancy, place, tutorialSnapshot, type GameSnapshot, type MoveResult, type Piece } from '../core';
import type { Music } from '../audio/music';
import type { Sfx } from '../audio/sfx';
import type { Textures } from './assets';
import { CapyTile } from './capyTile';
import {
  BOARD_FRAME, CAPTION_POS, CELL, COLORS, DRAG_LIFT, GRID_X, GRID_Y, H, HELP_BUTTON, ORANGE_CENTER, ORANGE_COUNTER, RECORD_POS, SCORE_POS, SETTINGS_BUTTON, STEP,
  TRAY, TRAY_CENTERS, TRAY_SCALE, W, cellX, cellY, type Pose,
} from './layout';
import { Tweens, ease } from './tween';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SAVE_KEY = 'capivara-blocos.partida';
const RECORD_KEY = 'capivara-blocos.recorde';
const TUTORIAL_KEY = 'capivara-blocos.tutorial-visto';
const CAPTION_DRAG = 'Arraste a peça até completar a linha';
const CAPTION_RULE = 'Linha ou coluna cheia some.\nO resto fica onde está.';
const SLEEP_AFTER_MS = 20000;
const SCARED_OCCUPANCY = 0.75;
/** Tempo entre a peca encaixar e a fileira limpa comecar a sumir; o som de eliminar entra junto. */
const CLEAR_DELAY_MS = 300;
/** Intervalo entre a saida de uma laranjinha e a da seguinte, na mesma limpeza. */
const ORANGE_STAGGER_MS = 90;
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
const newSeed = () => (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;

/** Texto de varias linhas, centralizado, que quebra na largura dada. */
function paragraph(text: string, size: number, color: number, width: number, weight: '400' | '600' | '700' = '600'): Text {
  const t = label(text, size, color, weight);
  t.style.wordWrap = true;
  t.style.wordWrapWidth = width;
  t.style.align = 'center';
  t.style.lineHeight = Math.round(size * 1.3);
  return t;
}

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

/** O audio do jogo: a musica e os efeitos, cada um com sua chave no painel de configuracoes. */
export interface GameAudio {
  music: Pick<Music, 'enabled' | 'setEnabled'>;
  sfx: Pick<Sfx, 'enabled' | 'setEnabled' | 'play' | 'clear' | 'tick'>;
}

interface Drag {
  index: number;
  view: PieceView;
  col: number;
  row: number;
  valid: boolean;
  /** Altura do dedo na tela-base; a peca fica desenhada acima dele. */
  fingerY: number;
}

export class GameView {
  readonly root = new Container();
  game: Game;
  private tweens = new Tweens();
  private time = 0;
  private idle = 0;
  private sleeping = false;
  /** O tabuleiro estava cheio a ponto de assustar as capivaras na ultima jogada; o guincho toca so na virada. */
  private scared = false;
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

  /** Partida de estreia: 'drag' espera a jogada guiada; 'explain' mostra a regra logo depois dela. */
  private tutorial: 'drag' | 'explain' | null = null;
  private hintLayer = new Container();
  private hand = new Graphics();
  private targetHint = new Graphics();
  private caption = paragraph('', 17, COLORS.ink, 330, '700');
  private handClock = 0;

  constructor(private tex: Textures, stage: Container, private audio: GameAudio | null = null) {
    this.record = Number(storageGet(RECORD_KEY) ?? 0) || 0;
    this.game = this.loadOrNew();
    this.shownScore = this.game.score;
    this.scared = occupancy(this.game.board) > SCARED_OCCUPANCY;

    this.buildBackground();
    this.buildBoard();
    this.buildHud();
    this.buildTrayZones();
    // camadas so de desenho nao participam do toque; sem isso uma capivara taparia a zona de arrastar atras dela
    this.buildHints();
    for (const layer of [this.boardLayer, this.ghost, this.trayLayer, this.fxLayer, this.dragLayer, this.hintLayer]) layer.eventMode = 'none';
    this.root.addChild(this.boardLayer, this.ghost, this.trayLayer, this.fxLayer, this.dragLayer, this.hintLayer, this.overlay);
    stage.addChild(this.root);

    stage.eventMode = 'static';
    stage.on('pointermove', (e) => this.onMove(e));
    stage.on('pointerup', () => this.onUp());
    stage.on('pointerupoutside', () => this.onUp());
    stage.on('pointerdown', () => this.wake());

    this.syncBoard();
    this.fillTray(false);
    this.refreshHud();
    if (this.tutorial === 'drag') this.setCaption(CAPTION_DRAG);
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
    // primeira vez neste aparelho: partida de estreia, com uma jogada guiada
    if (storageGet(TUTORIAL_KEY) !== '1') {
      this.tutorial = 'drag';
      return Game.restore(tutorialSnapshot(newSeed()));
    }
    return new Game(newSeed());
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

    const settings = new Graphics();
    settings.roundRect(SETTINGS_BUTTON.x, SETTINGS_BUTTON.y, SETTINGS_BUTTON.w, SETTINGS_BUTTON.h, 10).fill(COLORS.white);
    settings.eventMode = 'static';
    settings.cursor = 'pointer';
    settings.hitArea = new Rectangle(SETTINGS_BUTTON.x - 6, SETTINGS_BUTTON.y - 6, SETTINGS_BUTTON.w + 12, SETTINGS_BUTTON.h + 12);
    settings.on('pointertap', () => this.showSettings());
    // engrenagem desenhada: um simbolo de texto mudaria de cara de um aparelho para outro
    const gx = SETTINGS_BUTTON.x + SETTINGS_BUTTON.w / 2;
    const gy = SETTINGS_BUTTON.y + SETTINGS_BUTTON.h / 2;
    const gear: number[] = [];
    for (let tooth = 0; tooth < 8; tooth++) {
      const a = (tooth * Math.PI) / 4;
      for (const [da, r] of [[-0.3, 7], [-0.17, 10], [0.17, 10], [0.3, 7]]) gear.push(gx + Math.cos(a + da) * r, gy + Math.sin(a + da) * r);
    }
    const settingsIcon = new Graphics();
    settingsIcon.poly(gear).fill(COLORS.ink);
    settingsIcon.circle(gx, gy, 3.2).fill(COLORS.white);
    settingsIcon.eventMode = 'none';

    const help = new Graphics();
    help.roundRect(HELP_BUTTON.x, HELP_BUTTON.y, HELP_BUTTON.w, HELP_BUTTON.h, 10).fill(COLORS.white);
    help.eventMode = 'static';
    help.cursor = 'pointer';
    help.hitArea = new Rectangle(HELP_BUTTON.x - 2, HELP_BUTTON.y - 6, HELP_BUTTON.w + 8, HELP_BUTTON.h + 12);
    help.on('pointertap', () => this.showHelp());
    const helpIcon = label('?', 20, COLORS.ink, '700');
    helpIcon.position.set(HELP_BUTTON.x + HELP_BUTTON.w / 2, HELP_BUTTON.y + HELP_BUTTON.h / 2);

    this.root.addChild(this.scoreText, this.recordText, this.comboText, pill, this.orangeText, settings, settingsIcon, help, helpIcon);
  }

  private buildHints(): void {
    this.caption.position.set(CAPTION_POS.x, CAPTION_POS.y);
    this.caption.alpha = 0;
    // "dedo": um circulo branco com contorno, que mostra o caminho do arrasto
    this.hand.circle(0, 0, 14).fill({ color: COLORS.white, alpha: 0.95 }).stroke({ width: 3, color: COLORS.ink });
    this.hand.circle(0, 0, 4).fill(COLORS.ink);
    this.hand.visible = false;
    this.hintLayer.addChild(this.targetHint, this.caption, this.hand);
  }

  private setCaption(text: string): void {
    if (text === '') {
      const a0 = this.caption.alpha;
      this.tweens.add(250, (p) => (this.caption.alpha = a0 * (1 - p)));
      return;
    }
    this.caption.text = text;
    this.tweens.add(250, (p) => (this.caption.alpha = p));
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

  /** As figuras da capivara foram trocadas (outro tamanho de tela): reaplica em todas as capivaras. */
  refreshCapys(): void {
    for (const row of this.tiles) for (const tile of row) tile.refresh();
    for (const view of [...this.trayViews, this.drag?.view]) if (view && !view.destroyed) for (const tile of view.tiles) tile.refresh();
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
      // a peca pode ser encaixada ou trocada antes de a animacao acabar: ai a animacao para (ver `alive` em tween.ts)
      if (animate) this.tweens.add(260, (p) => view.scale.set(view.trayScale * ease.backOut(p)), { delay: 120 + i * 70, alive: () => !view.destroyed });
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
    this.drag = { index, view, col: -1, row: -1, valid: false, fingerY: H };
    this.sound('pegar');
    this.dragLayer.addChild(view);
    // encaixada em menos de 90 ms, a peca e destruida com esta animacao ainda rodando
    this.tweens.add(90, (p) => view.scale.set(view.trayScale + (1 - view.trayScale) * ease.out(p)), { alive: () => !view.destroyed });
    this.onMove(e);
  }

  private onMove(e: FederatedPointerEvent): void {
    const d = this.drag;
    if (!d) return;
    const p = this.root.toLocal(e.global);
    d.fingerY = p.y;
    const cx = p.x;
    const cy = p.y - DRAG_LIFT - d.view.pxH / 2;
    d.view.position.set(cx, cy);
    const col = Math.round((cx - d.view.pxW / 2 - GRID_X) / STEP);
    const row = Math.round((cy - d.view.pxH / 2 - GRID_Y) / STEP);
    // um tique a cada casa do tabuleiro que a peca cruza
    if ((col !== d.col || row !== d.row) && this.insideBoard(d.view.piece, col, row)) this.audio?.sfx.tick();
    d.col = col;
    d.row = row;
    d.valid = this.game.canPlay(d.index, d.col, d.row);
    // na jogada guiada so vale o lugar que fecha a linha
    if (this.tutorial === 'drag' && (d.col !== TUTORIAL_MOVE.col || d.row !== TUTORIAL_MOVE.row)) d.valid = false;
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
      // solta fora da bandeja onde nao cabe; com o dedo ainda na bandeja a peca so foi devolvida e volta em silencio
      if (d.fingerY < TRAY.y) this.sound('invalido');
      const [tx, ty] = TRAY_CENTERS[d.index];
      const { x, y } = d.view.position;
      const s0 = d.view.scale.x;
      this.trayLayer.addChild(d.view);
      this.tweens.add(160, (p) => {
        const k = ease.out(p);
        d.view.position.set(x + (tx - x) * k, y + (ty - y) * k);
        d.view.scale.set(s0 + (d.view.trayScale - s0) * k);
      }, { alive: () => !d.view.destroyed });
      return;
    }
    const center = { x: cellX(d.col) + d.view.pxW / 2, y: cellY(d.row) + d.view.pxH / 2 };
    d.view.destroy({ children: true });
    this.trayViews[d.index] = null;
    this.sound('encaixar');
    this.applyResult(result, center);
  }

  /** A peca inteira esta sobre casas do tabuleiro. */
  private insideBoard(piece: Piece, col: number, row: number): boolean {
    return col >= 0 && row >= 0 && col + piece.shape.width <= SIZE && row + piece.shape.height <= SIZE;
  }

  /** Toca um efeito pelo nome; sem audio (testes) nao faz nada. */
  private sound(id: string, delayMs = 0): void {
    this.audio?.sfx.play(id, { delay: delayMs / 1000 });
  }

  // ---------- resultado da jogada ----------

  private applyResult(result: MoveResult, center: { x: number; y: number }): void {
    this.syncBoard();

    if (this.tutorial === 'explain') {
      this.tutorial = null;
      this.setCaption('');
    } else if (this.tutorial === 'drag') {
      // a jogada guiada foi feita: mostra a regra e nao repete a estreia neste aparelho
      this.tutorial = 'explain';
      storageSet(TUTORIAL_KEY, '1');
      this.targetHint.clear();
      this.hand.visible = false;
      this.tweens.after(550, () => this.setCaption(CAPTION_RULE));
    }

    // capivaras recem-encaixadas amassam ao cair na agua
    for (const cell of result.placed) {
      const tile = this.tiles[cell.row][cell.col];
      if (!tile.visible) continue;
      this.tweens.add(120, (p) => tile.body.scale.set(1 + 0.08 * (1 - p), 0.85 + 0.15 * ease.out(p)), { done: () => tile.body.scale.set(1) });
      this.splash(cellX(cell.col) + CELL / 2, cellY(cell.row) + CELL - 6, 2);
    }

    // capivaras limpas relaxam, sobem e somem
    let flying = 0;
    result.cleared.forEach((cell, i) => {
      const fx = new CapyTile(this.tex, false);
      fx.setLook(cell.tone, cell.orange);
      fx.setPose('relax');
      fx.position.set(cellX(cell.col), cellY(cell.row));
      this.fxLayer.addChild(fx);
      const delay = CLEAR_DELAY_MS + i * 12;
      this.tweens.after(delay, () => this.splash(cellX(cell.col) + CELL / 2, cellY(cell.row) + CELL / 2, 6));
      this.tweens.add(250, (p) => {
        fx.y = cellY(cell.row) - 8 * ease.out(p);
        fx.alpha = 1 - p;
      }, { delay, done: () => fx.destroy({ children: true }) });
      // as laranjinhas saem uma depois da outra, para o som de cada uma nao cair em cima do da outra
      if (cell.orange) this.flyOrange(cellX(cell.col) + ORANGE_CENTER.x, cellY(cell.row) + ORANGE_CENTER.y, delay + ORANGE_STAGGER_MS * flying++);
    });

    if (result.cleared.length > 0) {
      // fileira limpa: o arpejo sobe com o combo, a agua respinga e as capivaras relaxam
      this.audio?.sfx.clear(result.combo, CLEAR_DELAY_MS / 1000);
      this.sound('respingo', CLEAR_DELAY_MS);
      this.sound('capi_suspiro', CLEAR_DELAY_MS);
    }
    // o guincho toca quando o tabuleiro passa a assustar as capivaras, nao a cada jogada com ele cheio
    const scared = occupancy(this.game.board) > SCARED_OCCUPANCY;
    if (scared && !this.scared) this.sound('capi_guincho');
    this.scared = scared;

    this.popup(`+${fmt(result.scoreGained)}`, center.x, center.y, result.lines.rows.length + result.lines.cols.length > 0 ? 22 : 16);
    if (result.combo >= 2 && result.cleared.length > 0) this.showCombo(`Combo ×${result.combo}`);
    if (result.emptyBoardBonus) this.showCombo('Banho vazio! +1.000');

    if (result.newTray) this.fillTray(true);
    this.save();
    this.refreshHud();
    if (result.over) {
      this.tweens.after(900, () => {
        // com recorde batido, o som do recorde entra no lugar do de fim de partida
        this.sound(this.isRecord() ? 'recorde' : 'fim_partida');
        this.showGameOver();
      });
    }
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
        this.sound('laranjinha');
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
    this.closeOverlay();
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
    const best = label(this.isRecord() ? 'Novo recorde!' : `Recorde ${fmt(this.record)}`, 15, COLORS.inkSoft);
    best.position.set(195, 440);
    const button = new Graphics();
    button.roundRect(95, 468, 200, 48, 24).fill(COLORS.orange);
    button.eventMode = 'static';
    button.cursor = 'pointer';
    button.on('pointertap', () => {
      this.sound('botao');
      this.newGame();
    });
    const buttonText = label('Jogar de novo', 18, COLORS.white, '700');
    buttonText.position.set(195, 492);
    this.overlay.addChild(dim, panel, title, score, best, button, buttonText);
    this.overlay.alpha = 0;
    this.tweens.add(220, (p) => (this.overlay.alpha = p));
  }

  /** A partida bateu o recorde (vale tambem a primeira partida com pontos). */
  private isRecord(): boolean {
    return this.game.score >= this.record && this.game.score > 0;
  }

  /** Painel de configuracoes: as chaves Musica e Efeitos, independentes, e o recomecar partida. */
  private showSettings(): void {
    if (this.overlay.children.length > 0) return;
    this.sound('botao');
    const dim = new Graphics();
    dim.rect(0, 0, W, H).fill({ color: 0x1d2a30, alpha: 0.6 });
    dim.eventMode = 'static';
    const panel = new Graphics();
    panel.roundRect(45, 262, 300, 320, 24).fill(COLORS.white);
    panel.eventMode = 'none';
    const title = label('Configurações', 24, COLORS.ink, '700');
    title.position.set(195, 304);
    this.overlay.addChild(dim, panel, title);

    const audio = this.audio;
    const switches: [string, () => boolean, (on: boolean) => void][] = audio
      ? [
          ['Música', () => audio.music.enabled, (on) => audio.music.setEnabled(on)],
          ['Efeitos', () => audio.sfx.enabled, (on) => audio.sfx.setEnabled(on)],
        ]
      : [];
    switches.forEach(([name, isOn, set], i) => {
      const y = 360 + i * 56;
      const text = label(name, 18, COLORS.ink, '700');
      text.anchor.set(0, 0.5);
      text.position.set(75, y);
      // a chave: trilho laranja com o botao a direita quando ligada, cinza com o botao a esquerda quando desligada
      const toggle = new Graphics();
      const draw = () => {
        const on = isOn();
        toggle.clear();
        toggle.roundRect(263, y - 15, 52, 30, 15).fill(on ? COLORS.orange : 0xcfc4b4);
        toggle.circle(on ? 300 : 278, y, 12).fill(COLORS.white);
      };
      draw();
      toggle.eventMode = 'static';
      toggle.cursor = 'pointer';
      toggle.hitArea = new Rectangle(60, y - 26, 270, 52);
      toggle.on('pointertap', () => {
        set(!isOn());
        draw();
        // depois da troca: ligar os efeitos ja se ouve, desligar fica em silencio
        this.sound('botao');
      });
      this.overlay.addChild(text, toggle);
    });

    const restart = new Graphics();
    restart.roundRect(95, 456, 200, 44, 22).fill(COLORS.white).stroke({ width: 2, color: COLORS.inkSoft });
    restart.eventMode = 'static';
    restart.cursor = 'pointer';
    restart.on('pointertap', () => {
      this.sound('botao');
      this.newGame();
    });
    const restartText = label('Recomeçar partida', 16, COLORS.ink, '700');
    restartText.position.set(195, 478);

    const close = new Graphics();
    close.roundRect(95, 514, 200, 48, 24).fill(COLORS.orange);
    close.eventMode = 'static';
    close.cursor = 'pointer';
    close.on('pointertap', () => {
      this.sound('botao');
      this.closeOverlay();
    });
    const closeText = label('Fechar', 18, COLORS.white, '700');
    closeText.position.set(195, 538);

    this.overlay.addChild(restart, restartText, close, closeText);
    this.overlay.alpha = 0;
    this.tweens.add(200, (p) => (this.overlay.alpha = p));
  }

  /** Painel "Como jogar": a regra em tres frases, com um antes e depois da limpeza. */
  private showHelp(): void {
    if (this.overlay.children.length > 0) return;
    this.sound('botao');
    const dim = new Graphics();
    dim.rect(0, 0, W, H).fill({ color: 0x1d2a30, alpha: 0.6 });
    dim.eventMode = 'static';
    const panel = new Graphics();
    panel.roundRect(30, 214, 330, 452, 24).fill(COLORS.white);
    panel.eventMode = 'none';
    const title = label('Como jogar', 24, COLORS.ink, '700');
    title.position.set(195, 252);

    // antes e depois: a linha cheia some, as capivaras de cima ficam no lugar
    const art = new Graphics();
    art.eventMode = 'none';
    const mini = (ox: number, bottomFull: boolean) => {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const x = ox + c * 26;
          const y = 286 + r * 26;
          art.roundRect(x, y, 24, 24, 5).fill(r === 2 && bottomFull ? 0xfff3b0 : 0x8ed1e6);
          const capy = (r === 2 && bottomFull) || (r === 1 && (c === 1 || c === 2)) || (r === 0 && c === 2);
          if (capy) art.circle(x + 12, y + 13, 8).fill(0xb57e48);
        }
      }
    };
    mini(66, true);
    mini(222, false);
    const arrow = label('→', 26, COLORS.inkSoft, '700');
    arrow.position.set(195, 324);

    const lines = [
      'Arraste as peças para o tabuleiro.',
      'Linha ou coluna cheia some. O resto fica onde está: nada desce.',
      'A partida acaba quando nenhuma peça cabe.',
    ].map((text, i) => {
      const t = paragraph(text, 15, COLORS.ink, 280, '600');
      t.position.set(195, 400 + i * 56);
      return t;
    });

    const button = new Graphics();
    button.roundRect(95, 562, 200, 48, 24).fill(COLORS.orange);
    button.eventMode = 'static';
    button.cursor = 'pointer';
    button.on('pointertap', () => {
      this.sound('botao');
      this.closeOverlay();
    });
    const buttonText = label('Entendi', 18, COLORS.white, '700');
    buttonText.position.set(195, 586);

    // recomeca com a partida de estreia, para rever a jogada guiada
    const replayZone = new Graphics();
    replayZone.roundRect(75, 620, 240, 36, 18).fill({ color: COLORS.white, alpha: 0.001 });
    replayZone.eventMode = 'static';
    replayZone.cursor = 'pointer';
    replayZone.on('pointertap', () => {
      this.sound('botao');
      this.newGame(true);
    });
    const replayText = label('Ver a jogada guiada', 15, COLORS.inkSoft, '700');
    replayText.position.set(195, 638);

    this.overlay.addChild(dim, panel, title, art, arrow, ...lines, button, buttonText, replayZone, replayText);
    this.overlay.alpha = 0;
    this.tweens.add(200, (p) => (this.overlay.alpha = p));
  }

  private closeOverlay(): void {
    this.overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  /** Comeca outra partida. Com `guided`, comeca pela partida de estreia com a jogada guiada. */
  newGame(guided = false): void {
    this.closeOverlay();
    this.tutorial = guided ? 'drag' : null;
    this.handClock = 0;
    this.targetHint.clear();
    this.hand.visible = false;
    this.setCaption(guided ? CAPTION_DRAG : '');
    this.game = guided ? Game.restore(tutorialSnapshot(newSeed())) : new Game(newSeed());
    this.shownScore = 0;
    this.scared = false;
    this.drag = null;
    this.ghost.clear();
    for (const view of this.trayViews) if (view && !view.destroyed) view.destroy({ children: true });
    this.trayViews = [null, null, null];
    this.syncBoard();
    this.fillTray(true);
    this.save();
    this.refreshHud();
  }

  // ---------- dicas da partida de estreia ----------

  /** Na jogada guiada: o lugar de destino pulsa e o "dedo" percorre o caminho do arrasto. */
  private animateHints(ms: number): void {
    if (this.tutorial !== 'drag') return;
    const pulse = 0.3 + 0.2 * Math.sin((this.time / 900) * Math.PI * 2);
    this.targetHint.clear();
    for (let i = 0; i < 3; i++) {
      this.targetHint.roundRect(cellX(TUTORIAL_MOVE.col + i), cellY(TUTORIAL_MOVE.row), CELL, CELL, 6).fill({ color: COLORS.white, alpha: pulse });
    }

    if (this.drag) {
      this.hand.visible = false;
      this.handClock = 0;
      return;
    }
    this.handClock += ms;
    const t = (this.handClock % 1800) / 1800;
    const [sx, sy] = TRAY_CENTERS[TUTORIAL_MOVE.tray];
    // o dedo termina abaixo do destino, porque a peca fica acima dele
    const ex = cellX(TUTORIAL_MOVE.col) + (2 * STEP + CELL) / 2;
    const ey = cellY(TUTORIAL_MOVE.row) + CELL + DRAG_LIFT;
    const k = t < 0.15 ? 0 : t > 0.75 ? 1 : ease.out((t - 0.15) / 0.6);
    this.hand.visible = true;
    this.hand.position.set(sx + (ex - sx) * k, sy + (ey - sy) * k);
    this.hand.alpha = t < 0.1 ? t / 0.1 : t > 0.85 ? Math.max(0, 1 - (t - 0.85) / 0.15) : 1;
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

    this.animateHints(ms);

    for (const row of this.tiles) for (const tile of row) if (tile.visible) tile.animate(this.time);
    for (const view of this.trayViews) if (view && !view.destroyed) for (const tile of view.tiles) tile.animate(this.time);

    if (this.shownScore !== this.game.score) {
      const diff = this.game.score - this.shownScore;
      this.shownScore = Math.abs(diff) < 1 ? this.game.score : this.shownScore + diff * Math.min(1, ms / 120);
      this.scoreText.text = fmt(this.shownScore);
    } else if (this.scoreText.text !== fmt(this.game.score)) {
      this.scoreText.text = fmt(this.game.score);
    }
  }
}
