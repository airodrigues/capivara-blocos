import sonsJson from '../assets/audio/sons.json?raw';
import { GESTURES, defaultStorage, loadBytes, type GestureTarget, type MusicStorage } from './music';

/** O que o jogo usa do sons.json: a lista de sons, as notas do combo e o arpejo do som de eliminar. */
export interface SfxConfig {
  sounds: { id: string; ms: number }[];
  /** Semitons acima da amostra para cada nivel de combo (nivel 1 = primeira nota). */
  combo: { sample: string; semitones: number[] };
  /** Som de eliminar: disparos da amostra, um a cada `interval` segundos, cada um com seu ganho. */
  clear: { sample: string; semitones: number[]; interval: number; gains: number[] };
}

/** Um disparo de som: qual amostra, daqui a quantos segundos, em que velocidade e com que ganho. */
export interface Shot {
  id: string;
  delay: number;
  rate: number;
  gain: number;
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isNumberList = (value: unknown): value is number[] => Array.isArray(value) && value.length > 0 && value.every(isNumber);

/** Le `sons`, `combo` e `eliminar` do sons.json e recusa o que nao da para tocar. */
export function parseSfxConfig(json: unknown): SfxConfig {
  const file = (json ?? {}) as {
    sons?: unknown;
    combo?: { amostra?: unknown; semitons?: unknown };
    eliminar?: { amostra?: unknown; semitons?: unknown; intervalo_s?: unknown; ganho?: unknown };
  };
  if (!Array.isArray(file.sons) || file.sons.length === 0) throw new Error('sons.json: falta a lista `sons`');
  const sounds = file.sons.map((entry: { id?: unknown; ms?: unknown }) => {
    if (typeof entry?.id !== 'string' || entry.id === '') throw new Error('sons.json: todo som precisa de `id`');
    return { id: entry.id, ms: isNumber(entry.ms) ? entry.ms : 0 };
  });
  const ids = new Set(sounds.map((sound) => sound.id));
  if (ids.size !== sounds.length) throw new Error('sons.json: ha `id` repetido');

  const combo = file.combo;
  if (typeof combo?.amostra !== 'string' || !ids.has(combo.amostra)) throw new Error('sons.json: combo.amostra precisa ser o `id` de um som');
  if (!isNumberList(combo.semitons)) throw new Error('sons.json: combo.semitons precisa ser uma lista de numeros');

  const clear = file.eliminar;
  if (typeof clear?.amostra !== 'string' || !ids.has(clear.amostra)) throw new Error('sons.json: eliminar.amostra precisa ser o `id` de um som');
  if (!isNumberList(clear.semitons)) throw new Error('sons.json: eliminar.semitons precisa ser uma lista de numeros');
  if (!isNumber(clear.intervalo_s) || clear.intervalo_s <= 0) throw new Error('sons.json: eliminar.intervalo_s precisa ser maior que zero');
  if (!isNumberList(clear.ganho) || clear.ganho.length !== clear.semitons.length || clear.ganho.some((g) => g < 0)) {
    throw new Error('sons.json: eliminar.ganho precisa de um ganho para cada semitom');
  }
  return {
    sounds,
    combo: { sample: combo.amostra, semitones: combo.semitons },
    clear: { sample: clear.amostra, semitones: clear.semitons, interval: clear.intervalo_s, gains: clear.ganho },
  };
}

/** Velocidade de reproducao que sobe a amostra em `semitones` semitons. */
export function semitoneRate(semitones: number): number {
  return 2 ** (semitones / 12);
}

/** Semitons da nota do combo no nivel dado; o nivel 1 e a primeira nota e depois da ultima a nota nao sobe mais. */
export function comboSemitones(config: SfxConfig, level: number): number {
  const notes = config.combo.semitones;
  const index = Math.min(notes.length - 1, Math.max(0, Math.floor(level) - 1));
  return notes[index];
}

/**
 * Os disparos do som de eliminar: o arpejo do sons.json, subido pela nota do nivel de combo
 * (o sons.json pede para somar os semitons do nivel aos do arpejo).
 */
export function clearShots(config: SfxConfig, level = 1, delay = 0): Shot[] {
  const base = comboSemitones(config, level);
  return config.clear.semitones.map((semitones, i) => ({
    id: config.clear.sample,
    delay: delay + i * config.clear.interval,
    rate: semitoneRate(base + semitones),
    gain: config.clear.gains[i],
  }));
}

/** O tique do arrasto varia de velocidade para nao soar como metralhadora (LEIAME dos sons). */
export const TICK_RATE_MIN = 0.94;
export const TICK_RATE_MAX = 1.06;
export function tickRate(random = Math.random()): number {
  return TICK_RATE_MIN + (TICK_RATE_MAX - TICK_RATE_MIN) * random;
}

/** Onde fica guardada a escolha do jogador; so '0' (efeitos desligados) muda o padrao. */
export const SFX_ENABLED_KEY = 'capivara-blocos.efeitos';

/** A escolha guardada: sem nada guardado os efeitos ficam ligados. */
export function sfxEnabledFrom(stored: string | null): boolean {
  return stored !== '0';
}

/**
 * Arquivo de cada som pelo `id`: `<id>.m4a` ou `<id>.wav` na pasta de audio, com preferencia pelo m4a.
 * O campo `arquivo` do sons.json nao e usado, para a copia do sons.json ficar igual ao original.
 */
export function sfxFiles(urls: Record<string, string>): Map<string, string> {
  const files = new Map<string, string>();
  for (const [path, url] of Object.entries(urls)) {
    const match = /([^/]+)\.(m4a|wav)$/.exec(path);
    if (!match) continue;
    if (match[2] === 'm4a' || !files.has(match[1])) files.set(match[1], url);
  }
  return files;
}

/** Os arquivos de audio que entram no jogo, pelo nome sem extensao. */
export const SFX_FILES = sfxFiles(
  import.meta.glob<string>('../assets/audio/*.{m4a,wav}', { query: '?url', import: 'default', eager: true }),
);

/** Ganho do no dos efeitos: os arquivos ja estao igualados e a musica e que toca mais baixo. */
export const SFX_GAIN = 1;
/** Um som pedido antes de o audio estar pronto ainda toca se o atraso for de ate este tempo, em segundos. */
export const SFX_LATE_LIMIT_S = 0.3;

/** Quem tem o contexto de audio do jogo: a musica. */
export interface AudioHost {
  context(): AudioContext;
}

export interface SfxOptions {
  config?: SfxConfig;
  storage?: MusicStorage | null;
  files?: Map<string, string>;
  /** Relogio em milissegundos, para saber ha quanto tempo um som foi pedido. */
  now?: () => number;
}

interface Pending {
  id: string;
  rate: number;
  gain: number;
  /** O som pode ser parado no meio (ver `parar`). */
  paravel: boolean;
  /** Instante, no relogio `now`, em que o som deveria comecar. */
  due: number;
}

/** Um som que comecou a tocar: `at` e o instante no relogio do audio. Serve para conferir sem ouvir. */
export interface PlayedShot {
  id: string;
  at: number;
  rate: number;
  gain: number;
}

const LOG_LIMIT = 500;

/**
 * Os efeitos sonoros do jogo, no mesmo contexto de audio da musica e com no de ganho proprio:
 * desligar os efeitos nao mexe na musica, e desligar a musica nao mexe neles.
 * Nenhuma falha de audio pode parar o jogo: os erros viram aviso no console.
 */
export class Sfx {
  readonly config: SfxConfig;
  /** Os ultimos sons que comecaram a tocar. */
  readonly log: PlayedShot[] = [];
  private readonly storage: MusicStorage | null;
  private readonly files: Map<string, string>;
  private readonly now: () => number;
  private isEnabled: boolean;
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private bytes = new Map<string, Promise<ArrayBuffer>>();
  private buffers = new Map<string, AudioBuffer>();
  private failed = new Set<string>();
  private loading: Promise<void> | null = null;
  private pending: Pending[] = [];
  /** Os sons paraveis que estao tocando, com o no de ganho de cada um (para sumir numa rampa). */
  private paraveis = new Map<string, Set<{ source: AudioBufferSourceNode; gain: GainNode }>>();

  constructor(private readonly host: AudioHost, options: SfxOptions = {}) {
    this.config = options.config ?? parseSfxConfig(JSON.parse(sonsJson));
    this.storage = options.storage === undefined ? defaultStorage() : options.storage;
    this.files = options.files ?? SFX_FILES;
    this.now = options.now ?? (() => performance.now());
    let stored: string | null = null;
    try {
      stored = this.storage?.getItem(SFX_ENABLED_KEY) ?? null;
    } catch {
      /* sem armazenamento: vale o padrao, efeitos ligados */
    }
    this.isEnabled = sfxEnabledFrom(stored);
  }

  /** A escolha do jogador: efeitos ligados (padrao) ou desligados. Fica guardada entre aberturas do jogo. */
  get enabled(): boolean {
    return this.isEnabled;
  }

  /** Liga ou desliga os efeitos por escolha do jogador e guarda a escolha. So mexe nos efeitos. */
  setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
    try {
      this.storage?.setItem(SFX_ENABLED_KEY, enabled ? '1' : '0');
    } catch {
      /* sem armazenamento: a escolha vale so nesta abertura */
    }
    if (enabled) this.unlock();
    else this.pending = [];
    // rampa curta: desligar corta o que estiver tocando sem dar estalo
    if (this.ctx && this.gainNode) this.gainNode.gain.setTargetAtTime(enabled ? SFX_GAIN : 0, this.ctx.currentTime, 0.015);
  }

  /**
   * Prepara os efeitos no primeiro toque do jogador; antes disso o navegador nao deixa tocar e nada e criado.
   * Com os efeitos desligados o toque nao cria nada.
   */
  arm(target: GestureTarget = window): void {
    // baixar nao depende do toque: adianta os arquivos para o primeiro som nao esperar a rede
    if (this.isEnabled) {
      for (const { id } of this.config.sounds) {
        const url = this.files.get(id);
        if (url) void this.fetchBytes(id, url);
      }
    }
    const onGesture = () => {
      if (this.isEnabled) this.unlock();
      // o primeiro evento pode nao liberar o audio em todo aparelho: so para de ouvir quando ele estiver rodando
      const done = () => {
        if (this.ctx && this.ctx.state !== 'running') return;
        for (const name of GESTURES) target.removeEventListener(name, onGesture);
      };
      if (this.ctx) void this.ctx.resume().then(done, () => undefined);
      else done();
    };
    for (const name of GESTURES) target.addEventListener(name, onGesture);
  }

  /** Cria o no dos efeitos, libera o audio e decodifica os arquivos. Chamar dentro de um toque do jogador. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const ctx = this.host.context();
        const gain = ctx.createGain();
        gain.gain.value = this.isEnabled ? SFX_GAIN : 0;
        gain.connect(ctx.destination);
        // quando o audio volta a rodar (primeiro toque, volta do segundo plano), toca o que ainda estiver em tempo
        ctx.addEventListener('statechange', () => this.flush());
        this.ctx = ctx;
        this.gainNode = gain;
      }
      const ctx = this.ctx;
      void ctx.resume().then(() => this.flush(), () => undefined);
      this.loading ??= this.loadAll(ctx);
    } catch (error) {
      console.warn('efeitos: audio indisponivel', error);
    }
  }

  /** Verdadeiro quando o audio esta liberado e todos os arquivos foram decodificados. */
  get ready(): boolean {
    return this.ctx?.state === 'running' && this.config.sounds.every((sound) => this.buffers.has(sound.id));
  }

  /** Nos do audio, para conferir no console. */
  get nodes(): { ctx: AudioContext | null; gain: GainNode | null } {
    return { ctx: this.ctx, gain: this.gainNode };
  }

  /**
   * Toca um som pelo `id`. `rate` muda a velocidade (e a altura), `delay` atrasa o comeco em segundos.
   * Pedido antes de o audio estar pronto (o primeiro toque do jogo), o som espera e ainda toca se der tempo.
   * Com `paravel`, o som pode ser cortado no meio por `parar` (a festa, que um toque pula).
   */
  play(id: string, { rate = 1, gain = 1, delay = 0, paravel = false }: { rate?: number; gain?: number; delay?: number; paravel?: boolean } = {}): void {
    if (!this.isEnabled) return;
    const shot: Pending = { id, rate, gain, paravel, due: this.now() + delay * 1000 };
    if (this.start(shot)) return;
    this.pending = this.pending.filter((other) => !this.isLate(other));
    // com o jogo em segundo plano a musica suspende o contexto: o som espera, sem forcar o audio a voltar
    this.pending.push(shot);
  }

  /** Para o som paravel `id` que estiver tocando (ou esperando o audio), sumindo em `fade` segundos. */
  parar(id: string, fade = 0.12): void {
    this.pending = this.pending.filter((shot) => shot.id !== id);
    const tocando = this.paraveis.get(id);
    const ctx = this.ctx;
    if (!tocando || !ctx) return;
    for (const { source, gain } of tocando) {
      try {
        gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 4);
        source.stop(ctx.currentTime + fade);
      } catch (error) {
        console.warn(`efeitos: erro ao parar ${id}`, error);
      }
    }
    tocando.clear();
  }

  /** Nota do combo no nivel dado (nivel 1 = do; sobe ate a sexta nota). */
  combo(level: number, delay = 0): void {
    this.play(this.config.combo.sample, { rate: semitoneRate(comboSemitones(this.config, level)), delay });
  }

  /** Som de eliminar: o arpejo, subido pela nota do nivel de combo. */
  clear(level = 1, delay = 0): void {
    for (const shot of clearShots(this.config, level, delay)) this.play(shot.id, shot);
  }

  /** Tique do arrasto, com a velocidade variando um pouco a cada vez. */
  tick(): void {
    this.play('arrastar_tique', { rate: tickRate() });
  }

  private isLate(shot: Pending): boolean {
    return (this.now() - shot.due) / 1000 > SFX_LATE_LIMIT_S;
  }

  /** Comeca o som se o audio estiver pronto. Devolve falso quando ele precisa esperar. */
  private start(shot: Pending): boolean {
    // som sem arquivo, que nao decodificou ou velho demais: descartado
    if (!this.files.has(shot.id) || this.failed.has(shot.id) || this.isLate(shot)) return true;
    const ctx = this.ctx;
    const buffer = this.buffers.get(shot.id);
    if (!ctx || !this.gainNode || ctx.state !== 'running' || !buffer) return false;
    try {
      const at = ctx.currentTime + Math.max(0, (shot.due - this.now()) / 1000);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = shot.rate;
      let last: AudioNode = source;
      if (shot.gain !== 1 || shot.paravel) {
        const gain = ctx.createGain();
        gain.gain.value = shot.gain;
        source.connect(gain);
        last = gain;
        if (shot.paravel) {
          const set = this.paraveis.get(shot.id) ?? new Set();
          this.paraveis.set(shot.id, set);
          set.add({ source, gain });
        }
      }
      last.connect(this.gainNode);
      source.onended = () => {
        source.disconnect();
        if (last !== source) last.disconnect();
        const set = this.paraveis.get(shot.id);
        if (set) for (const item of set) if (item.source === source) set.delete(item);
      };
      source.start(at);
      this.log.push({ id: shot.id, at, rate: shot.rate, gain: shot.gain });
      if (this.log.length > LOG_LIMIT) this.log.splice(0, this.log.length - LOG_LIMIT);
    } catch (error) {
      console.warn(`efeitos: erro ao tocar ${shot.id}`, error);
    }
    return true;
  }

  /** Toca o que estava esperando o audio ficar pronto. */
  private flush(): void {
    if (this.pending.length > 0) this.pending = this.pending.filter((shot) => !this.start(shot));
  }

  /** Bytes de um arquivo, baixados uma vez so; uma falha nao fica guardada, para a proxima tentativa baixar de novo. */
  private fetchBytes(id: string, url: string): Promise<ArrayBuffer> {
    let bytes = this.bytes.get(id);
    if (!bytes) {
      bytes = loadBytes(url);
      this.bytes.set(id, bytes);
      bytes.catch(() => this.bytes.delete(id));
    }
    return bytes;
  }

  private loadAll(ctx: AudioContext): Promise<void> {
    const jobs = this.config.sounds.map(async ({ id }) => {
      const url = this.files.get(id);
      try {
        if (!url) throw new Error('arquivo nao encontrado na pasta de audio');
        this.buffers.set(id, await ctx.decodeAudioData(await this.fetchBytes(id, url)));
        // decodificar consome os bytes: nao servem para outra vez
        this.bytes.delete(id);
        this.flush();
      } catch (error) {
        this.failed.add(id);
        console.warn(`efeitos: nao foi possivel carregar ${id}`, error);
      }
    });
    return Promise.all(jobs).then(() => undefined);
  }
}
