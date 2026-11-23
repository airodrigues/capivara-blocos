/** Animacoes simples por tempo: cada tween recebe o progresso de 0 a 1. */
interface Tween {
  delay: number;
  elapsed: number;
  duration: number;
  update: (p: number) => void;
  done?: () => void;
  alive?: () => boolean;
}

export interface TweenOptions {
  delay?: number;
  done?: () => void;
  /**
   * Enquanto devolver verdadeiro a animacao segue. Quando o objeto animado deixa de existir (uma peca destruida),
   * a animacao para na hora, sem chamar `update` nem `done`.
   */
  alive?: () => boolean;
}

export const ease = {
  out: (p: number) => 1 - (1 - p) * (1 - p),
  in: (p: number) => p * p,
  backOut: (p: number) => 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2),
};

export class Tweens {
  private list: Tween[] = [];

  add(duration: number, update: (p: number) => void, opts: TweenOptions = {}): void {
    this.list.push({ delay: opts.delay ?? 0, elapsed: 0, duration, update, done: opts.done, alive: opts.alive });
  }

  /** Chama `fn` depois de `ms` milissegundos. */
  after(ms: number, fn: () => void): void {
    this.add(0, () => {}, { delay: ms, done: fn });
  }

  tick(ms: number): void {
    const running = this.list;
    this.list = [];
    for (const t of running) {
      // um erro aqui subiria ate o relogio do PixiJS, que para de pedir quadros e congela a tela:
      // a animacao com erro e descartada e as outras seguem
      try {
        if (t.alive && !t.alive()) continue;
        if (t.delay > 0) {
          t.delay -= ms;
          this.list.push(t);
          continue;
        }
        t.elapsed += ms;
        const p = t.duration <= 0 ? 1 : Math.min(1, t.elapsed / t.duration);
        t.update(p);
        if (p < 1) this.list.push(t);
        else t.done?.();
      } catch (error) {
        console.warn('animacao descartada por erro', error);
      }
    }
  }
}
