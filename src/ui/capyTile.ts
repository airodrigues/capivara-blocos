import { Container, Sprite } from 'pixi.js';
import type { Textures } from './assets';
import { CELL, TONE_NAMES, type Pose } from './layout';

const SCALE = CELL / 300;

function layer(tex: Textures, name: string): Sprite {
  const s = new Sprite(tex[name]);
  s.scale.set(SCALE);
  return s;
}

/**
 * Uma capivara numa celula de 44 pontos, em camadas: agua (opcional), capivara, palpebras, laranja, linha d'agua.
 * A capivara amassa e boia em torno do centro da base.
 */
export class CapyTile extends Container {
  readonly body = new Container();
  private capy: Sprite;
  private lids: Sprite;
  private orange: Sprite;
  private tone = 0;
  private pose: Pose = 'parada';
  /** Fase propria para as capivaras nao boiarem em sincronia. */
  readonly phase = Math.random() * Math.PI * 2;
  /** Milissegundos ate a proxima piscada. */
  blinkIn = 1000 + Math.random() * 4000;
  private blinkLeft = 0;

  constructor(private tex: Textures, withWater: boolean) {
    super();
    if (withWater) this.addChild(layer(tex, 'agua_celula'));
    this.capy = layer(tex, 'capi_parada_caramelo');
    this.lids = layer(tex, 'palpebras_caramelo');
    this.lids.visible = false;
    this.orange = layer(tex, 'laranja');
    this.orange.visible = false;
    this.body.addChild(this.capy, this.lids, this.orange);
    this.body.pivot.set(CELL / 2, CELL);
    this.body.position.set(CELL / 2, CELL);
    this.addChild(this.body, layer(tex, 'agua_linha'));
  }

  setLook(tone: number, orange: boolean): void {
    this.tone = tone;
    this.orange.visible = orange;
    this.lids.texture = this.tex[`palpebras_${TONE_NAMES[tone]}`];
    this.refresh();
  }

  setPose(pose: Pose): void {
    if (pose === this.pose) return;
    this.pose = pose;
    this.refresh();
  }

  private refresh(): void {
    this.capy.texture = this.tex[`capi_${this.pose}_${TONE_NAMES[this.tone]}`];
    if (this.pose !== 'parada') this.lids.visible = false;
  }

  /** Piscar e boiar. `time` e o relogio do jogo em milissegundos. */
  animate(ms: number, time: number): void {
    this.body.y = CELL + Math.sin((time / 3000) * Math.PI * 2 + this.phase) * 0.8;
    if (this.pose !== 'parada') return;
    if (this.blinkLeft > 0) {
      this.blinkLeft -= ms;
      if (this.blinkLeft <= 0) this.lids.visible = false;
      return;
    }
    this.blinkIn -= ms;
    if (this.blinkIn <= 0) {
      this.lids.visible = true;
      this.blinkLeft = 160;
      this.blinkIn = 2500 + Math.random() * 3500;
    }
  }
}
