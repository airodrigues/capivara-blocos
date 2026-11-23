import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { ease } from './tween';
import { flightAt, type Flight } from './fxMath';

/** Os desenhos das particulas. Cada tipo e desenhado uma vez so e todas as particulas do tipo usam o mesmo desenho. */
export type ParticleKind = 'drop' | 'ring' | 'spark' | 'puff';

const WATER_EDGE = 0x3d94b8;

let shapes: Record<ParticleKind, GraphicsContext> | null = null;
function contexts(): Record<ParticleKind, GraphicsContext> {
  if (shapes) return shapes;
  const star: number[] = [];
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 6 : 2.1;
    star.push(Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r);
  }
  shapes = {
    // gota: branca com beira azul-escura, senao some na agua clara
    drop: new GraphicsContext().circle(0, 0, 4).fill(0xffffff).stroke({ width: 1.4, color: WATER_EDGE }),
    // onda: elipse achatada, como um anel visto na superficie da agua
    ring: new GraphicsContext()
      .ellipse(0, 0, 21.4, 15.2).stroke({ width: 1.2, color: WATER_EDGE, alpha: 0.55 })
      .ellipse(0, 0, 20, 14).stroke({ width: 2.6, color: 0xffffff }),
    // brilho: estrela de 4 pontas dourada
    spark: new GraphicsContext().poly(star).fill(0xfff3b0).stroke({ width: 1.1, color: 0xe58a1f }),
    // vapor: bolinha branca macia
    puff: new GraphicsContext().circle(0, 0, 7).fill({ color: 0xffffff, alpha: 0.6 }),
  };
  return shapes;
}

export interface ParticleOptions extends Flight {
  /** Duracao em milissegundos. */
  life: number;
  /** Espera antes de aparecer, em milissegundos. */
  delay?: number;
  /** Escala no comeco e no fim da vida. */
  scale?: [number, number];
  alpha?: number;
  /** Fracao da vida a partir da qual a particula comeca a sumir. */
  fadeFrom?: number;
  /** Giro em radianos por segundo. */
  spin?: number;
}

interface Particle extends Required<ParticleOptions> {
  kind: ParticleKind;
  g: Graphics;
  age: number;
}

/**
 * Particulas com reserva: os desenhos sao reaproveitados e ha um teto de particulas vivas.
 * Com o teto cheio, a particula nova e descartada: o efeito perde um detalhe, o jogo nao perde quadro.
 */
export class Particles extends Container {
  private live: Particle[] = [];
  private spare: Record<ParticleKind, Graphics[]> = { drop: [], ring: [], spark: [], puff: [] };

  constructor(readonly max = 300) {
    super();
    this.eventMode = 'none';
  }

  get count(): number {
    return this.live.length;
  }

  spawn(kind: ParticleKind, o: ParticleOptions): boolean {
    if (this.live.length >= this.max) return false;
    const g = this.spare[kind].pop() ?? this.addChild(new Graphics(contexts()[kind]));
    const p: Particle = { kind, g, age: 0, delay: 0, scale: [1, 1], alpha: 1, fadeFrom: 0.6, spin: 0, ...o };
    g.rotation = 0;
    this.live.push(p);
    this.place(p);
    return true;
  }

  private place(p: Particle): void {
    const ms = p.age - p.delay;
    p.g.visible = ms >= 0;
    if (ms < 0) return;
    const t = Math.min(1, ms / p.life);
    const pos = flightAt(p, ms);
    p.g.position.set(pos.x, pos.y);
    p.g.scale.set(p.scale[0] + (p.scale[1] - p.scale[0]) * ease.out(t));
    p.g.alpha = p.alpha * (t < p.fadeFrom ? 1 : 1 - (t - p.fadeFrom) / (1 - p.fadeFrom));
    if (p.spin !== 0) p.g.rotation = (p.spin * ms) / 1000;
  }

  tick(ms: number): void {
    if (this.live.length === 0) return;
    let kept = 0;
    for (const p of this.live) {
      p.age += ms;
      if (p.age - p.delay >= p.life) {
        p.g.visible = false;
        this.spare[p.kind].push(p.g);
        continue;
      }
      this.place(p);
      this.live[kept++] = p;
    }
    this.live.length = kept;
  }

  /** Apaga tudo na hora (partida nova). */
  reset(): void {
    for (const p of this.live) {
      p.g.visible = false;
      this.spare[p.kind].push(p.g);
    }
    this.live.length = 0;
  }
}
