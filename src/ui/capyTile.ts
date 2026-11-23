import { Container, Graphics, Sprite } from 'pixi.js';
import type { Friend } from './album';
import type { Textures } from './assets';
import type { Accessory } from './bando';
import { CELL, COLORS, HEAD_ANCHOR, TONE_NAMES, type Pose } from './layout';

/** Agua e linha d'agua sao imagens de 300 px por celula. */
const SCALE = CELL / 300;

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

/** Deslocamento somado ao boiar num quadro: posicao em pontos, escala e giro do corpo. */
export interface Offset {
  x: number;
  y: number;
  sx: number;
  sy: number;
  rot: number;
}

/** Um impulso na capivara (cair, amassar, balancar, pular): recebe o progresso de 0 a 1 e soma em `o`. */
export type MotionFn = (p: number, o: Offset) => void;

interface Motion {
  start: number;
  duration: number;
  fn: MotionFn;
  hold: boolean;
}

/**
 * Uma capivara numa celula de 44 pontos, em camadas: agua (opcional), capivara, o que ela leva na cabeca (amigo,
 * laranjinha ou acessorio do bando), linha d'agua e o "z" do sono.
 * A capivara amassa e boia em torno do centro da base, e o que esta na cabeca dela vai junto, por estar no mesmo `body`.
 */
export class CapyTile extends Container {
  /** Pixels reais da tela por ponto do jogo (escala da janela x densidade). Quem redimensiona a tela atualiza. */
  static pixelsPerPoint = 1;

  readonly body = new Container();
  private capy: Sprite;
  /** Amigo, laranjinha ou acessorio: figura na mesma caixa da capivara, sobreposta nela (a cabeca fica no mesmo lugar nas 4 poses). */
  private worn = new Sprite();
  private water: Sprite | null = null;
  private line: Sprite;
  private zzz = sleepZ();
  /** Impulsos em andamento; varios podem agir na mesma capivara e sao somados a cada quadro. */
  private motions: Motion[] = [];
  private offset: Offset = { x: 0, y: 0, sx: 1, sy: 1, rot: 0 };
  /** Animada: da pulinhos enquanto a fileira dela esta para ser completada. O valor desencontra as vizinhas. */
  private excited: number | null = null;
  private tone = 0;
  private pose: Pose = 'parada';
  private orange = false;
  private accessory: Accessory | null = null;
  private friend: Friend | null = null;
  /** Fase propria para as capivaras nao boiarem em sincronia. */
  readonly phase = Math.random() * Math.PI * 2;

  /** So as capivaras do tabuleiro ficam em lugar fixo; as de peca (bandeja e arrasto) andam e mudam de escala. */
  private onBoard: boolean;

  constructor(private tex: Textures, withWater: boolean) {
    super();
    this.onBoard = !withWater;
    if (withWater) this.water = this.addChild(layer(tex, 'agua_celula'));
    this.line = layer(tex, 'agua_linha');
    this.capy = new Sprite();
    this.body.addChild(this.capy, this.worn);
    this.body.pivot.set(CELL / 2, CELL);
    this.body.position.set(CELL / 2, CELL);
    this.addChild(this.body, this.line, this.zzz);
    this.refresh();
  }

  /**
   * O amigo, a laranjinha e o acessorio ocupam o mesmo lugar na cabeca: quem leva amigo nao mostra mais nada, e
   * quem carrega laranja nao mostra acessorio.
   */
  setLook(tone: number, orange: boolean, accessory: Accessory | null = null, friend: Friend | null = null): void {
    this.tone = tone;
    this.orange = orange;
    this.accessory = accessory;
    this.friend = friend;
    this.refresh();
  }

  /** Nome da figura que esta na cabeca (`amigo_sapo`, `acess_laranjinha`, `acess_chapeu`...), ou null quando nao ha nada. */
  get wornName(): string | null {
    if (this.friend) return `amigo_${this.friend}`;
    if (this.orange) return 'acess_laranjinha';
    return this.accessory ? `acess_${this.accessory}` : null;
  }

  setPose(pose: Pose): void {
    if (pose === this.pose) return;
    this.pose = pose;
    this.refresh();
  }

  /** Aplica a figura da pose e do tom atuais e a do que esta na cabeca. Chamar tambem quando as texturas forem trocadas. */
  refresh(): void {
    const texture = this.tex[`capi_${this.pose}_${TONE_NAMES[this.tone]}`];
    this.capy.texture = texture;
    // a caixa quadrada da figura vale uma celula, qualquer que seja o lado em pixels do arquivo
    this.capy.scale.set(CELL / texture.width);
    const worn = this.wornName;
    this.worn.visible = worn !== null;
    if (worn !== null) {
      this.worn.texture = this.tex[worn];
      this.worn.scale.set(CELL / this.worn.texture.width);
    }
    if (this.pose !== 'dormindo') this.zzz.visible = false;
  }

  /**
   * Tira a capivara da agua: com 1 somem a celula de agua e a linha d'agua (peca no ar, capivara pulando);
   * com 0 ela esta no banho.
   */
  setLift(k: number): void {
    if (this.water) this.water.alpha = 1 - k;
    this.line.alpha = 1 - k;
  }

  /**
   * Agenda um impulso: comeca no instante `start` do relogio do jogo e dura `duration` ms.
   * Com `hold`, o estado inicial ja vale antes de comecar (a capivara que vai cair ja aparece no alto).
   */
  move(start: number, duration: number, fn: MotionFn, hold = false): void {
    this.motions.push({ start, duration, fn, hold });
  }

  /** Larga todos os impulsos e volta ao repouso (a celula esvaziou ou a partida recomecou). */
  clearMotions(): void {
    this.motions.length = 0;
    this.excited = null;
    this.body.position.set(CELL / 2, CELL);
    this.body.scale.set(1);
    this.body.rotation = 0;
  }

  /** Liga ou desliga os pulinhos de quem esta numa fileira prestes a ser completada. */
  setExcited(phase: number | null): void {
    this.excited = phase;
  }

  /** Boiar, impulsos e, dormindo, soltar "z". `time` e o relogio do jogo em milissegundos. */
  animate(time: number): void {
    // Quando cada ponto vale um numero inteiro de pixels (tela-base em densidade 1, 2 ou 3), a capivara do
    // tabuleiro cai exata nos pixels e o boiar anda em pixels inteiros: fora deles a figura seria reamostrada e
    // perderia nitidez. Nos outros tamanhos de janela ela ja e reamostrada, e o boiar segue suave.
    const bob = Math.sin((time / 3000) * Math.PI * 2 + this.phase) * 0.8;
    const px = CapyTile.pixelsPerPoint;
    const moving = this.motions.length > 0 || this.excited !== null;
    const exact = !moving && this.onBoard && Math.abs(px - Math.round(px)) < 0.001;
    const o = this.offset;
    o.x = 0;
    o.y = 0;
    o.sx = 1;
    o.sy = 1;
    o.rot = 0;
    if (this.motions.length > 0) {
      let kept = 0;
      for (const m of this.motions) {
        if (time < m.start) {
          if (m.hold) m.fn(0, o);
          this.motions[kept++] = m;
          continue;
        }
        const p = m.duration <= 0 ? 1 : Math.min(1, (time - m.start) / m.duration);
        m.fn(p, o);
        if (p < 1) this.motions[kept++] = m;
      }
      this.motions.length = kept;
    }
    // pulinho curto, com um amassar leve no chao
    if (this.excited !== null) {
      const hop = Math.abs(Math.sin(time / 190 + this.excited));
      o.y -= 4 * hop;
      o.sy *= 0.94 + 0.08 * hop;
    }
    this.body.position.set(CELL / 2 + o.x, CELL + (exact ? Math.round(bob * px) / px : bob) + o.y);
    this.body.scale.set(o.sx, o.sy);
    this.body.rotation = o.rot;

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
