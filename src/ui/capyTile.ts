import { Container, Graphics, Sprite } from 'pixi.js';
import type { Textures } from './assets';
import { CELL, COLORS, HEAD_ANCHOR, TONE_NAMES, type Pose } from './layout';

/** Agua, linha d'agua e laranja sao imagens de 300 px por celula. */
const SCALE = CELL / 300;
/** Na imagem da laranja, o centro da base da laranja fica neste ponto. */
const ORANGE_BASE = { x: 150, y: 80 };

/** O "z" do sono nasce ao lado da cabeca e sobe para o canto livre da celula, em pontos. */
const Z_FROM = { x: HEAD_ANCHOR.x * CELL - 7, y: HEAD_ANCHOR.y * CELL - 3 };
const Z_TO = { x: Z_FROM.x - 4, y: Z_FROM.y - 9 };
const Z_SIZE = 6;
/** Um "z" a cada ciclo; ele fica visivel na primeira parte do ciclo. */
const Z_CYCLE_MS = 3200;
const Z_VISIBLE = 0.65;

function layer(tex: Textures, name: string): Sprite {
  const s = new Sprite(tex[name]);
  s.scale.set(SCALE);
  return s;
}

/** Um "z" pequeno: traco escuro sobre contorno branco, para aparecer na agua e sobre qualquer tom de pelagem. */
function sleepZ(): Graphics {
  const g = new Graphics();
  const path = () => g.moveTo(0, 0).lineTo(Z_SIZE, 0).lineTo(0, Z_SIZE).lineTo(Z_SIZE, Z_SIZE);
  path().stroke({ width: 3.2, color: COLORS.white, cap: 'round', join: 'round' });
  path().stroke({ width: 1.5, color: COLORS.ink, cap: 'round', join: 'round' });
  g.pivot.set(Z_SIZE / 2, Z_SIZE / 2);
  g.visible = false;
  return g;
}

/**
 * Uma capivara numa celula de 44 pontos, em camadas: agua (opcional), capivara, laranja, linha d'agua e o "z" do sono.
 * A capivara amassa e boia em torno do centro da base.
 */
export class CapyTile extends Container {
  /** Pixels reais da tela por ponto do jogo (escala da janela x densidade). Quem redimensiona a tela atualiza. */
  static pixelsPerPoint = 1;

  readonly body = new Container();
  private capy: Sprite;
  private orange: Sprite;
  private zzz = sleepZ();
  private tone = 0;
  private pose: Pose = 'parada';
  /** Fase propria para as capivaras nao boiarem em sincronia. */
  readonly phase = Math.random() * Math.PI * 2;

  /** So as capivaras do tabuleiro ficam em lugar fixo; as de peca (bandeja e arrasto) andam e mudam de escala. */
  private onBoard: boolean;

  constructor(private tex: Textures, withWater: boolean) {
    super();
    this.onBoard = !withWater;
    if (withWater) this.addChild(layer(tex, 'agua_celula'));
    this.capy = new Sprite();
    this.orange = layer(tex, 'laranja');
    // a base da laranja apoia no topo da cabeca
    this.orange.position.set(HEAD_ANCHOR.x * CELL - ORANGE_BASE.x * SCALE, HEAD_ANCHOR.y * CELL - ORANGE_BASE.y * SCALE);
    this.orange.visible = false;
    this.body.addChild(this.capy, this.orange);
    this.body.pivot.set(CELL / 2, CELL);
    this.body.position.set(CELL / 2, CELL);
    this.addChild(this.body, layer(tex, 'agua_linha'), this.zzz);
    this.refresh();
  }

  setLook(tone: number, orange: boolean): void {
    this.tone = tone;
    this.orange.visible = orange;
    this.refresh();
  }

  setPose(pose: Pose): void {
    if (pose === this.pose) return;
    this.pose = pose;
    this.refresh();
  }

  /** Aplica a figura da pose e do tom atuais. Chamar tambem quando as texturas da capivara forem trocadas. */
  refresh(): void {
    const texture = this.tex[`capi_${this.pose}_${TONE_NAMES[this.tone]}`];
    this.capy.texture = texture;
    // a caixa quadrada da figura vale uma celula, qualquer que seja o lado em pixels do arquivo
    this.capy.scale.set(CELL / texture.width);
    if (this.pose !== 'dormindo') this.zzz.visible = false;
  }

  /** Boiar e, dormindo, soltar "z". `time` e o relogio do jogo em milissegundos. */
  animate(time: number): void {
    // Quando cada ponto vale um numero inteiro de pixels (tela-base em densidade 1, 2 ou 3), a capivara do
    // tabuleiro cai exata nos pixels e o boiar anda em pixels inteiros: fora deles a figura seria reamostrada e
    // perderia nitidez. Nos outros tamanhos de janela ela ja e reamostrada, e o boiar segue suave.
    const bob = Math.sin((time / 3000) * Math.PI * 2 + this.phase) * 0.8;
    const px = CapyTile.pixelsPerPoint;
    const exact = this.onBoard && Math.abs(px - Math.round(px)) < 0.001;
    this.body.y = CELL + (exact ? Math.round(bob * px) / px : bob);

    if (this.pose !== 'dormindo') return;
    // a fase propria desencontra os "z" das capivaras vizinhas
    const t = ((time / Z_CYCLE_MS + this.phase / (Math.PI * 2)) % 1) / Z_VISIBLE;
    this.zzz.visible = t < 1;
    if (t >= 1) return;
    const rise = 1 - (1 - t) * (1 - t);
    this.zzz.position.set(Z_FROM.x + (Z_TO.x - Z_FROM.x) * t, Z_FROM.y + (Z_TO.y - Z_FROM.y) * rise);
    this.zzz.scale.set(0.7 + 0.5 * t);
    this.zzz.alpha = t < 0.15 ? t / 0.15 : t > 0.65 ? (1 - t) / 0.35 : 1;
  }
}
