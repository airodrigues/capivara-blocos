import { Container, Graphics, Rectangle, Sprite, Text, type Texture } from 'pixi.js';
import type { Rng } from '../core/rng';
import { ALTURA_FESTA, CORES_FESTA, DURACAO_FESTA_MS, estourosDaFesta, quadroDaFesta, type EstouroFesta, type PoseFesta } from './festa';
import { H, W } from './layout';
import { Particles } from './particles';

/** Medidas das poses exportadas (src/assets/festa/festa.json, de ferramentas/exportar_festa.py). */
export interface MedidasFesta {
  largura: number;
  altura: number;
  peX: number;
  peY: number;
  alturaCapivara: number;
  /** A taca erguida da B, em pixels da figura. */
  taca: { x: number; y: number; w: number; h: number };
}

/** Onde ficam os pes da capivara na tela (pontos): abaixo do painel de fim, com o texto embaixo deles. */
const PE_X = W / 2;
const PE_Y = 600;
const TEXTO_Y = PE_Y + 52;
/** Rastro do foguete: sobe por este tempo antes do estouro. */
const SUBIDA_MS = 380;
const FAISCAS = 34;
const CONFETES = 36;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/**
 * A festa do 1o lugar da semana, por cima do painel de fim (ver `festa.ts` para o roteiro). Le `quadroDaFesta` a
 * cada quadro; fogos e confete vem das particulas. Um toque em qualquer lugar pula a festa.
 */
export class FestaView extends Container {
  private dim = new Graphics();
  private palco = new Container();
  private sombra = new Graphics();
  private capivara = new Sprite();
  private brilho = new Graphics();
  private brilhoMascara = new Sprite();
  private texto: Text;
  private fx = new Particles(400);
  private ms = 0;
  private tocando = false;
  private estouros: (EstouroFesta & { subiu: boolean; estourou: boolean })[] = [];
  private rng: Rng | null = null;
  private aoAcabar: (() => void) | null = null;
  private escala: number;

  constructor(private poses: Record<PoseFesta, Texture>, private medidas: MedidasFesta) {
    super();
    this.escala = ALTURA_FESTA / medidas.alturaCapivara;
    this.dim.rect(0, 0, W, H).fill(0x0d1620);
    this.sombra.ellipse(0, 0, 62, 11).fill(0x000000);
    this.sombra.position.set(PE_X, PE_Y);
    this.capivara.anchor.set(medidas.peX / medidas.largura, medidas.peY / medidas.altura);
    this.brilhoMascara.anchor.copyFrom(this.capivara.anchor);
    this.brilhoMascara.texture = poses.B;
    // o brilho: uma faixa inclinada que atravessa a caixa da taca, recortada pelo desenho da B
    // a faixa e medida em pontos (a figura e desenhada em `escala`): cobre so as linhas da taca
    // (o copo e o pe: os 78% de cima da caixa, que embaixo tem as patinhas segurando a base)
    const alturaTaca = medidas.taca.h * this.escala * 0.78;
    this.brilho.rect(-7, -alturaTaca / 2, 14, alturaTaca).fill({ color: 0xffffff, alpha: 0.75 });
    this.brilho.skew.set(-0.35, 0);
    this.brilho.blendMode = 'add';
    this.brilho.mask = this.brilhoMascara;
    this.texto = new Text({
      text: '1º lugar da semana!',
      style: { fontFamily: FONT, fontSize: 30, fill: 0xffd65a, fontWeight: '800', stroke: { color: 0x5a3214, width: 6 } },
    });
    this.texto.resolution = 3;
    this.texto.anchor.set(0.5);
    this.texto.position.set(PE_X, TEXTO_Y);
    this.palco.addChild(this.fx, this.sombra, this.capivara, this.brilhoMascara, this.brilho, this.texto);
    this.addChild(this.dim, this.palco);
    this.visible = false;
    // um toque em qualquer lugar pula a festa (e nao chega ao painel de fim atras dela)
    this.eventMode = 'static';
    this.hitArea = new Rectangle(0, 0, W, H);
    this.on('pointertap', () => this.pular());
  }

  get emAndamento(): boolean {
    return this.tocando;
  }

  tocar(rng: Rng, aoAcabar: () => void): void {
    this.fx.reset();
    this.rng = rng;
    this.aoAcabar = aoAcabar;
    this.estouros = estourosDaFesta(rng).map((e) => ({ ...e, subiu: false, estourou: false }));
    this.ms = 0;
    this.tocando = true;
    this.visible = true;
    this.confete();
    this.desenhar();
  }

  /** Encerra na hora (toque, partida nova). */
  pular(): void {
    if (!this.tocando) return;
    this.tocando = false;
    this.visible = false;
    this.fx.reset();
    const fim = this.aoAcabar;
    this.aoAcabar = null;
    fim?.();
  }

  tick(ms: number): void {
    if (!this.tocando) return;
    this.ms += ms;
    this.fx.tick(ms);
    for (const e of this.estouros) {
      if (!e.subiu && this.ms >= e.ms - SUBIDA_MS) {
        e.subiu = true;
        this.foguete(e);
      }
      if (!e.estourou && this.ms >= e.ms) {
        e.estourou = true;
        this.estouro(e);
      }
    }
    if (this.ms >= DURACAO_FESTA_MS) {
      this.pular();
      return;
    }
    this.desenhar();
  }

  private desenhar(): void {
    const q = quadroDaFesta(this.ms);
    this.dim.alpha = q.escuro;
    this.capivara.texture = this.poses[q.pose];
    this.capivara.position.set(PE_X, PE_Y + q.y);
    this.capivara.scale.set(this.escala * q.escalaX, this.escala * q.escalaY);
    this.capivara.alpha = q.alfa;
    this.sombra.scale.set(q.sombra);
    this.sombra.alpha = 0.3 * q.alfa;
    // o tremor: o palco todo balanca de leve, uns 3 pontos, e para
    const t = q.tremor;
    this.palco.position.set(Math.sin(this.ms / 17) * 3 * t, Math.cos(this.ms / 23) * 2 * t);
    this.texto.alpha = q.texto;
    // o texto entra crescendo um pouco
    const entrada = Math.min(1, Math.max(0, (this.ms - 2400) / 220));
    this.texto.scale.set(q.texto > 0 ? 0.7 + 0.3 * (1 - (1 - entrada) ** 3) + 0.06 * Math.sin(Math.PI * entrada) : 1);
    // o brilho so aparece enquanto passa (0 < brilho < 1), na pose B parada
    const passando = q.pose === 'B' && q.brilho > 0 && q.brilho < 1;
    this.brilho.visible = passando;
    this.brilhoMascara.visible = passando;
    if (passando) {
      const m = this.medidas;
      this.brilhoMascara.position.copyFrom(this.capivara.position);
      this.brilhoMascara.scale.copyFrom(this.capivara.scale);
      const x = (m.taca.x + m.taca.w * (-0.15 + 1.3 * q.brilho) - m.peX) * this.escala;
      const y = (m.taca.y + m.taca.h * 0.39 - m.peY) * this.escala;
      this.brilho.position.set(PE_X + x, PE_Y + q.y + y);
      this.brilho.alpha = Math.sin(Math.PI * q.brilho) * q.alfa;
    }
  }

  private foguete(e: EstouroFesta): void {
    const x = PE_X + e.x;
    const y = PE_Y + e.y;
    const y0 = H + 10;
    const vy = (2 * (y - y0)) / (SUBIDA_MS / 1000); // chega parando (gravidade inversa abaixo)
    const gravity = -vy / (SUBIDA_MS / 1000);
    for (let i = 0; i < 5; i++) {
      this.fx.spawn('rastro', {
        x, y: y0, vx: 0, vy, gravity, life: SUBIDA_MS, delay: i * 24, scale: [1.4 - i * 0.2, 0.8], alpha: 1 - i * 0.16,
        fadeFrom: 0.85, tint: e.cor,
      });
    }
  }

  private estouro(e: EstouroFesta): void {
    const rng = this.rng!;
    const x = PE_X + e.x;
    const y = PE_Y + e.y;
    for (let i = 0; i < FAISCAS; i++) {
      const ang = (i / FAISCAS) * Math.PI * 2 + rng() * 0.2;
      const v = 170 + rng() * 90;
      this.fx.spawn('faisca', {
        x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, gravity: 170, life: 1000 + rng() * 300, scale: [2.1, 0.7],
        fadeFrom: 0.45, tint: e.cor,
      });
    }
    // o miolo: um clarao branco curto
    this.fx.spawn('faisca', { x, y, vx: 0, vy: 0, gravity: 0, life: 300, scale: [8, 2], fadeFrom: 0.2, tint: 0xffffff });
  }

  private confete(): void {
    const rng = this.rng!;
    for (let i = 0; i < CONFETES; i++) {
      this.fx.spawn('confete', {
        x: rng() * W, y: -10 - rng() * 60, vx: (rng() * 2 - 1) * 30, vy: 70 + rng() * 60, gravity: 25,
        life: 3000 + rng() * 600, delay: 450 + rng() * 2000, spin: (rng() * 2 - 1) * 8, fadeFrom: 0.8,
        tint: CORES_FESTA[i % CORES_FESTA.length],
      });
    }
  }
}
