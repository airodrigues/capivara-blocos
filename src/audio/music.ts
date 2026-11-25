import musicJson from '../assets/audio/musica.json?raw';
import musicUrl from '../assets/audio/musica.m4a?url';

/** O que o jogo usa do musica.json: os pontos do laco, em segundos do arquivo, e o ganho da musica. */
export interface MusicConfig {
  loopStart: number;
  loopEnd: number;
  gain: number;
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/**
 * Le `laco.inicio_s`, `laco.fim_s` e `ganho` do musica.json e recusa valores que nao dao um laco.
 * Os numeros ficam no arquivo porque a versao da musica e o ganho ainda podem mudar.
 */
export function parseMusicConfig(json: unknown): MusicConfig {
  const file = (json ?? {}) as { laco?: { inicio_s?: unknown; fim_s?: unknown }; ganho?: unknown };
  const loopStart = file.laco?.inicio_s;
  const loopEnd = file.laco?.fim_s;
  const gain = file.ganho;
  if (!isNumber(loopStart) || !isNumber(loopEnd) || loopStart < 0 || loopEnd <= loopStart) {
    throw new Error('musica.json: laco.inicio_s e laco.fim_s precisam ser numeros, com 0 <= inicio < fim');
  }
  if (!isNumber(gain) || gain < 0) throw new Error('musica.json: ganho precisa ser um numero maior ou igual a zero');
  return { loopStart, loopEnd, gain };
}

/**
 * Posicao no arquivo, em segundos, depois de `elapsed` segundos tocando a partir de `from`.
 * Ao chegar em `loopEnd` a musica volta para `loopStart`, nunca para o zero do arquivo.
 */
export function loopPosition(config: MusicConfig, elapsed: number, from = config.loopStart): number {
  const length = config.loopEnd - config.loopStart;
  const inLoop = (from - config.loopStart + elapsed) % length;
  return config.loopStart + ((inLoop + length) % length);
}

/**
 * O instante arredondado para uma amostra inteira do audio decodificado.
 * Com o laco terminando no meio de uma amostra (80,490917 s x 48000 = 3863564,016), o Chrome passa a ler
 * entre duas amostras depois de cada volta, e o desvio cresce a cada volta. Com amostras inteiras a volta e exata.
 */
export function snapToSample(seconds: number, sampleRate: number): number {
  return Math.round(seconds * sampleRate) / sampleRate;
}

/** Bytes do arquivo. Sem fetch quando ele esta embutido na pagina (versao de arquivo unico). */
export async function loadBytes(url: string): Promise<ArrayBuffer> {
  if (url.startsWith('data:')) {
    const binary = atob(url.slice(url.indexOf(',') + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`audio: ${response.status} ao baixar ${url}`);
  return response.arrayBuffer();
}

/** Onde fica guardada a escolha do jogador; so '0' (musica desligada) muda o padrao. */
export const MUSIC_ENABLED_KEY = 'capivara-blocos.musica';

/** A escolha guardada: sem nada guardado a musica fica ligada. */
export function musicEnabledFrom(stored: string | null): boolean {
  return stored !== '0';
}

/** O pedaco do localStorage que a musica usa. */
export type MusicStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** O localStorage, ou null quando o navegador nao deixa usar. */
export function defaultStorage(): MusicStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Quem avisa do toque do jogador: a janela, no jogo. */
export interface GestureTarget {
  addEventListener(name: string, listener: () => void): void;
  removeEventListener(name: string, listener: () => void): void;
}

/** A pagina, que avisa quando o jogo vai para segundo plano e quando volta. */
export interface PageTarget {
  readonly hidden: boolean;
  addEventListener(name: 'visibilitychange', listener: () => void): void;
}

/** Eventos que o navegador aceita como toque do jogador para liberar o audio (pointerdown nao serve no toque). */
export const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'] as const;

/**
 * A musica do jogo: um laco tocado entre dois pontos do arquivo, com ganho proprio.
 * Nenhuma falha de audio pode parar o jogo: os erros viram aviso no console.
 */
/** Fracao do ganho da musica enquanto a festa do 1o lugar toca por cima (ver `setDucked`). */
export const MUSIC_DUCK = 0.25;

export class Music {
  readonly config: MusicConfig;
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private buffer: Promise<AudioBuffer> | null = null;
  private source: AudioBufferSourceNode | null = null;
  private readonly storage: MusicStorage | null;
  private isEnabled: boolean;
  private on = false;
  private isMuted = false;
  private isDucked = false;
  private startedAt = 0;
  private startedFrom = 0;

  constructor(config: MusicConfig = parseMusicConfig(JSON.parse(musicJson)), storage: MusicStorage | null = defaultStorage()) {
    this.config = config;
    this.storage = storage;
    let stored: string | null = null;
    try {
      stored = storage?.getItem(MUSIC_ENABLED_KEY) ?? null;
    } catch {
      /* sem armazenamento: vale o padrao, musica ligada */
    }
    this.isEnabled = musicEnabledFrom(stored);
  }

  /** A escolha do jogador: musica ligada (padrao) ou desligada. Fica guardada entre aberturas do jogo. */
  get enabled(): boolean {
    return this.isEnabled;
  }

  /**
   * Liga ou desliga a musica por escolha do jogador e guarda a escolha.
   * So mexe na musica: os efeitos tem ganho proprio. Chamar dentro de um toque (o de uma opcao na tela).
   */
  setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
    try {
      this.storage?.setItem(MUSIC_ENABLED_KEY, enabled ? '1' : '0');
    } catch {
      /* sem armazenamento: a escolha vale so nesta abertura */
    }
    if (enabled) this.play();
    else this.stop();
  }

  /**
   * Liga a musica no primeiro toque do jogador; antes disso o navegador nao deixa tocar e nada e criado.
   * Se o jogador deixou a musica desligada, o toque nao liga nada.
   * Com o jogo em segundo plano o audio todo para (musica e efeitos, que usam o mesmo contexto) e volta ao reaparecer.
   */
  arm(target: GestureTarget = window, page: PageTarget | null = typeof document === 'undefined' ? null : document): void {
    let started = false;
    let listening = false;
    const stopListening = () => {
      listening = false;
      for (const name of GESTURES) target.removeEventListener(name, onGesture);
    };
    const listen = () => {
      if (listening) return;
      listening = true;
      for (const name of GESTURES) target.addEventListener(name, onGesture);
    };
    /** Pede para o audio rodar e para de ouvir toques quando ele estiver rodando. */
    const resume = () => {
      const ctx = this.ctx;
      if (!ctx) return stopListening();
      void ctx.resume().then(
        () => {
          if (ctx.state === 'running') stopListening();
        },
        () => undefined,
      );
    };
    const onGesture = () => {
      if (!started) {
        started = true;
        if (this.isEnabled) this.play();
      }
      // um toque pode nao liberar o audio em todo aparelho: segue ouvindo ate ele estar rodando
      resume();
    };
    listen();

    page?.addEventListener('visibilitychange', () => {
      const ctx = this.ctx;
      if (!ctx) return;
      if (page.hidden) {
        void ctx.suspend().catch(() => undefined);
      } else {
        // no iPhone o audio pode so voltar com um toque: volta a ouvir toques ate ele estar rodando
        listen();
        resume();
      }
    });
  }

  /** Liga a musica. Precisa ser chamada dentro de um toque do jogador na primeira vez. */
  play(from = this.config.loopStart): void {
    if (this.on) return;
    try {
      const ctx = this.context();
      this.on = true;
      void ctx.resume();
      void this.load(ctx).then(
        (buffer) => {
          if (this.on && !this.source) this.startSource(ctx, buffer, from);
        },
        (error: unknown) => {
          this.on = false;
          this.buffer = null;
          console.warn('musica: nao foi possivel carregar', error);
        },
      );
    } catch (error) {
      this.on = false;
      console.warn('musica: audio indisponivel', error);
    }
  }

  /** Desliga a musica. Ligar de novo comeca do inicio do laco. */
  stop(): void {
    this.on = false;
    const source = this.source;
    this.source = null;
    if (!source) return;
    try {
      source.stop();
      source.disconnect();
    } catch (error) {
      console.warn('musica: erro ao parar', error);
    }
  }

  /** Mudo: a musica continua correndo em silencio e volta no mesmo ponto. */
  setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (!this.ctx || !this.gainNode) return;
    // rampa curta para a troca nao dar estalo
    this.gainNode.gain.setTargetAtTime(this.targetGain(), this.ctx.currentTime, 0.015);
  }

  /** Abaixa a musica enquanto a festa do 1o lugar toca por cima, e volta depois, com rampa macia. */
  setDucked(ducked: boolean): void {
    this.isDucked = ducked;
    if (!this.ctx || !this.gainNode) return;
    this.gainNode.gain.setTargetAtTime(this.targetGain(), this.ctx.currentTime, 0.08);
  }

  private targetGain(): number {
    if (this.isMuted) return 0;
    return this.isDucked ? this.config.gain * MUSIC_DUCK : this.config.gain;
  }

  get muted(): boolean {
    return this.isMuted;
  }

  /** Verdadeiro quando ha som saindo do no da musica (ligada, carregada e com o audio liberado). */
  get playing(): boolean {
    return this.source !== null && this.ctx?.state === 'running';
  }

  /** Posicao no arquivo, em segundos, calculada pelo relogio do audio; null quando desligada. */
  get position(): number | null {
    if (!this.ctx || !this.source) return null;
    return loopPosition(this.config, this.ctx.currentTime - this.startedAt, this.startedFrom);
  }

  /** Nos do audio, para os efeitos usarem o mesmo contexto e para conferir no console. */
  get nodes(): { ctx: AudioContext | null; gain: GainNode | null; source: AudioBufferSourceNode | null } {
    return { ctx: this.ctx, gain: this.gainNode, source: this.source };
  }

  /**
   * O unico contexto de audio do jogo, criado na primeira vez que alguem precisa dele.
   * Os efeitos usam este mesmo contexto, com no de ganho proprio; chamar dentro de um toque do jogador.
   */
  context(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = this.targetGain();
      this.gainNode.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private load(ctx: AudioContext): Promise<AudioBuffer> {
    this.buffer ??= loadBytes(musicUrl).then((bytes) => ctx.decodeAudioData(bytes));
    return this.buffer;
  }

  private startSource(ctx: AudioContext, buffer: AudioBuffer, from: number): void {
    if (buffer.duration < this.config.loopEnd) {
      console.warn(`musica: o arquivo tem ${buffer.duration.toFixed(3)} s e o laco termina em ${this.config.loopEnd} s`);
    }
    const loopStart = snapToSample(this.config.loopStart, buffer.sampleRate);
    const loopEnd = snapToSample(this.config.loopEnd, buffer.sampleRate);
    const offset = from >= loopStart && from < loopEnd ? snapToSample(from, buffer.sampleRate) : loopStart;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = loopStart;
    source.loopEnd = loopEnd;
    source.connect(this.gainNode!);
    source.start(0, offset);
    this.source = source;
    this.startedAt = ctx.currentTime;
    this.startedFrom = offset;
  }
}
