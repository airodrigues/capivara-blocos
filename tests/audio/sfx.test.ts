import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Music, MUSIC_ENABLED_KEY, parseMusicConfig } from '../../src/audio/music';
import {
  SFX_ENABLED_KEY, SFX_FILES, SFX_LATE_LIMIT_S, Sfx, TICK_RATE_MAX, TICK_RATE_MIN,
  clearShots, comboSemitones, parseSfxConfig, semitoneRate, sfxEnabledFrom, sfxFiles, tickRate,
} from '../../src/audio/sfx';
import sonsJson from '../../src/assets/audio/sons.json?raw';

const original = JSON.parse(sonsJson) as {
  sons: { id: string; ms: number }[];
  combo: { amostra: string; semitons: number[]; velocidade: number[] };
  eliminar: { amostra: string; semitons: number[]; intervalo_s: number; ganho: number[] };
};
const config = parseSfxConfig(original);

describe('leitura do sons.json', () => {
  test('le os 14 sons, as 6 notas do combo e o arpejo de eliminar do arquivo copiado para o jogo', () => {
    expect(config.sounds.map((sound) => sound.id)).toEqual([
      'pegar', 'encaixar', 'invalido', 'botao', 'capi_suspiro', 'capi_guincho', 'respingo',
      'combo_marimba', 'laranjinha', 'amigo_novo', 'fim_partida', 'recorde', 'arrastar_tique', 'festa',
    ]);
    expect(config.combo).toEqual({ sample: 'combo_marimba', semitones: [0, 2, 4, 7, 9, 12] });
    expect(config.clear).toEqual({ sample: 'combo_marimba', semitones: [0, 4, 7, 12], interval: 0.075, gains: [0.8, 0.8, 0.8, 1] });
  });

  test('todo som do sons.json tem arquivo na pasta de audio do jogo', () => {
    for (const { id } of config.sounds) expect(SFX_FILES.get(id), id).toMatch(new RegExp(`${id}\\.(m4a|wav)`));
  });

  test('o arquivo e achado pelo id, com preferencia pelo m4a', () => {
    const files = sfxFiles({ '../a/pegar.wav': 'W1', '../a/pegar.m4a': 'M1', '../a/botao.wav': 'W2', '../a/sons.json': 'J' });
    expect([...files]).toEqual([['pegar', 'M1'], ['botao', 'W2']]);
    expect([...sfxFiles({ '../a/pegar.m4a': 'M1', '../a/pegar.wav': 'W1' })]).toEqual([['pegar', 'M1']]);
  });

  test('recusa arquivo sem sons, com amostra desconhecida ou com arpejo incompleto', () => {
    expect(() => parseSfxConfig(null)).toThrow();
    expect(() => parseSfxConfig({ ...original, sons: [] })).toThrow();
    expect(() => parseSfxConfig({ ...original, sons: [...original.sons, original.sons[0]] })).toThrow();
    expect(() => parseSfxConfig({ ...original, combo: { ...original.combo, amostra: 'nao_existe' } })).toThrow();
    expect(() => parseSfxConfig({ ...original, combo: { ...original.combo, semitons: [] } })).toThrow();
    expect(() => parseSfxConfig({ ...original, eliminar: { ...original.eliminar, intervalo_s: 0 } })).toThrow();
    expect(() => parseSfxConfig({ ...original, eliminar: { ...original.eliminar, ganho: [0.8, 1] } })).toThrow();
    expect(() => parseSfxConfig({ ...original, eliminar: undefined })).toThrow();
  });
});

describe('velocidade das notas', () => {
  test('a velocidade de cada nota do combo bate com a anotada no sons.json', () => {
    original.combo.semitons.forEach((semitones, i) => {
      expect(semitoneRate(semitones)).toBeCloseTo(original.combo.velocidade[i], 4);
      expect(semitoneRate(comboSemitones(config, i + 1))).toBeCloseTo(original.combo.velocidade[i], 4);
    });
    expect(semitoneRate(0)).toBe(1);
    expect(semitoneRate(12)).toBe(2);
  });

  test('o nivel 1 e a primeira nota e depois do nivel 6 a nota nao sobe mais', () => {
    expect(comboSemitones(config, 0)).toBe(0);
    expect(comboSemitones(config, 1)).toBe(0);
    expect(comboSemitones(config, 2)).toBe(2);
    expect(comboSemitones(config, 6)).toBe(12);
    expect(comboSemitones(config, 40)).toBe(12);
  });

  test('eliminar: quatro disparos (do, mi, sol, do), um a cada 75 ms, o ultimo mais forte', () => {
    const shots = clearShots(config);
    expect(shots.map((shot) => shot.id)).toEqual(['combo_marimba', 'combo_marimba', 'combo_marimba', 'combo_marimba']);
    expect(shots.map((shot) => shot.gain)).toEqual([0.8, 0.8, 0.8, 1]);
    [0, 0.075, 0.15, 0.225].forEach((delay, i) => expect(shots[i].delay).toBeCloseTo(delay, 9));
    [0, 4, 7, 12].forEach((semitones, i) => expect(shots[i].rate).toBeCloseTo(2 ** (semitones / 12), 9));
  });

  test('eliminar sobe com o combo e, no nivel mais alto, chega a 2 oitavas (4 vezes mais rapido)', () => {
    const level3 = clearShots(config, 3, 0.3);
    [4, 8, 11, 16].forEach((semitones, i) => expect(level3[i].rate).toBeCloseTo(2 ** (semitones / 12), 9));
    expect(level3[0].delay).toBeCloseTo(0.3, 9);
    expect(level3[3].delay).toBeCloseTo(0.525, 9);
    expect(clearShots(config, 6)[3].rate).toBeCloseTo(4, 9);
    expect(clearShots(config, 99)[3].rate).toBeCloseTo(4, 9);
  });

  test('o tique do arrasto varia entre 0,94 e 1,06', () => {
    expect(tickRate(0)).toBeCloseTo(TICK_RATE_MIN, 9);
    expect(tickRate(1)).toBeCloseTo(TICK_RATE_MAX, 9);
    expect(tickRate(0.5)).toBeCloseTo(1, 9);
    for (let i = 0; i < 50; i++) {
      const rate = tickRate();
      expect(rate).toBeGreaterThanOrEqual(0.94);
      expect(rate).toBeLessThanOrEqual(1.06);
    }
  });
});

const fakeStorage = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};
const noHost = { context: (): AudioContext => { throw new Error('sem audio no teste'); } };

describe('escolha do jogador: efeitos ligados ou desligados', () => {
  beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  test('sem nada guardado os efeitos ficam ligados; so a escolha de desligar os desliga', () => {
    expect(sfxEnabledFrom(null)).toBe(true);
    expect(sfxEnabledFrom('1')).toBe(true);
    expect(sfxEnabledFrom('0')).toBe(false);
  });

  test('comeca ligado e funciona sem armazenamento e sem audio', () => {
    expect(new Sfx(noHost, { storage: fakeStorage() }).enabled).toBe(true);
    const sfx = new Sfx(noHost, { storage: null });
    expect(sfx.enabled).toBe(true);
    sfx.setEnabled(false);
    expect(sfx.enabled).toBe(false);
    sfx.setEnabled(true); // sem audio: so a escolha muda, sem erro
    sfx.play('pegar');
    expect(sfx.enabled).toBe(true);
  });

  test('desligar e ligar ficam guardados e valem na proxima abertura do jogo', () => {
    const storage = fakeStorage();
    new Sfx(noHost, { storage }).setEnabled(false);
    expect(storage.data.get(SFX_ENABLED_KEY)).toBe('0');
    const reopened = new Sfx(noHost, { storage });
    expect(reopened.enabled).toBe(false);
    reopened.setEnabled(true);
    expect(storage.data.get(SFX_ENABLED_KEY)).toBe('1');
    expect(new Sfx(noHost, { storage }).enabled).toBe(true);
  });

  test('musica e efeitos sao escolhas independentes, cada uma com sua chave', () => {
    const storage = fakeStorage();
    const music = new Music(parseMusicConfig({ laco: { inicio_s: 0.5, fim_s: 80 }, ganho: 0.1 }), storage);
    const sfx = new Sfx(noHost, { storage });
    expect(SFX_ENABLED_KEY).not.toBe(MUSIC_ENABLED_KEY);

    sfx.setEnabled(false);
    expect(music.enabled).toBe(true);
    expect(storage.data.has(MUSIC_ENABLED_KEY)).toBe(false);

    sfx.setEnabled(true);
    music.setEnabled(false);
    expect(sfx.enabled).toBe(true);
    expect(storage.data.get(SFX_ENABLED_KEY)).toBe('1');
    expect(storage.data.get(MUSIC_ENABLED_KEY)).toBe('0');
    expect(new Sfx(noHost, { storage }).enabled).toBe(true);
    expect(new Music(music.config, storage).enabled).toBe(false);
  });
});

describe('tocar', () => {
  let created = 0;
  let clock = 0;
  class FakeParam {
    value = 1;
    targets: number[] = [];
    setTargetAtTime(value: number) {
      this.targets.push(value);
    }
  }
  class FakeNode {
    gain = new FakeParam();
    playbackRate = new FakeParam();
    buffer: unknown = null;
    onended: (() => void) | null = null;
    startedAt: number | null = null;
    connected: unknown[] = [];
    connect(node: unknown) {
      this.connected.push(node);
    }
    disconnect() {
      this.connected = [];
    }
    start(at: number) {
      this.startedAt = at;
    }
    stoppedAt: number | null = null;
    stop(at = 0) {
      this.stoppedAt = at;
    }
  }
  class FakeContext {
    state = 'suspended';
    currentTime = 10;
    destination = { name: 'saida' };
    gains: FakeNode[] = [];
    sources: FakeNode[] = [];
    listeners: (() => void)[] = [];
    constructor() {
      created++;
    }
    addEventListener(_name: string, listener: () => void) {
      this.listeners.push(listener);
    }
    createGain() {
      const node = new FakeNode();
      this.gains.push(node);
      return node;
    }
    createBufferSource() {
      const node = new FakeNode();
      this.sources.push(node);
      return node;
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    suspend() {
      this.state = 'suspended';
      return Promise.resolve();
    }
    decodeAudioData(bytes: ArrayBuffer) {
      return Promise.resolve({ bytes: bytes.byteLength });
    }
  }
  const files = new Map(config.sounds.map(({ id }) => [id, 'data:audio/mp4;base64,AAAA']));
  const musicConfig = parseMusicConfig({ laco: { inicio_s: 0.5, fim_s: 80 }, ganho: 0.1 });
  const settle = async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  const make = (stored: Record<string, string> = {}) => {
    const storage = fakeStorage(stored);
    const music = new Music(musicConfig, storage);
    const sfx = new Sfx(music, { storage, files, now: () => clock });
    return { music, sfx, storage, ctx: () => music.nodes.ctx as unknown as FakeContext };
  };
  const fakeTarget = () => {
    const listeners = new Map<string, () => void>();
    return {
      listeners,
      addEventListener: (name: string, fn: () => void) => void listeners.set(name, fn),
      removeEventListener: (name: string) => void listeners.delete(name),
    };
  };

  beforeEach(() => {
    created = 0;
    clock = 0;
    vi.stubGlobal('AudioContext', FakeContext);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test('antes do toque nada e criado; no toque, os efeitos usam o contexto da musica, com no de ganho proprio', async () => {
    const { music, sfx, ctx } = make();
    const target = fakeTarget();
    music.arm(target, null);
    sfx.arm(target);
    expect(created).toBe(0);
    expect(sfx.ready).toBe(false);
    for (const listener of [...target.listeners.values()]) listener();
    await settle();
    expect(created).toBe(1);
    expect(sfx.nodes.ctx).toBe(music.nodes.ctx);
    expect(sfx.nodes.gain).not.toBe(music.nodes.gain);
    expect((sfx.nodes.gain as unknown as FakeNode).connected).toEqual([ctx().destination]);
    expect(sfx.ready).toBe(true);
  });

  test('os arquivos sao baixados antes do toque, uma vez so, e o toque so decodifica', async () => {
    const fetched: string[] = [];
    vi.stubGlobal('fetch', (url: string) => {
      fetched.push(url);
      return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
    });
    const storage = fakeStorage();
    const music = new Music(musicConfig, storage);
    const remote = new Map(config.sounds.map(({ id }) => [id, `/audio/${id}.m4a`]));
    const sfx = new Sfx(music, { storage, files: remote, now: () => clock });
    const target = fakeTarget();
    sfx.arm(target);
    await settle();
    expect(fetched).toHaveLength(14);
    expect(created).toBe(0);
    target.listeners.get('pointerup')!();
    await settle();
    expect(fetched).toHaveLength(14);
    expect(sfx.ready).toBe(true);
  });

  test('com a musica desligada os efeitos tocam do mesmo jeito', async () => {
    const { music, sfx, ctx } = make({ [MUSIC_ENABLED_KEY]: '0' });
    const target = fakeTarget();
    music.arm(target, null);
    sfx.arm(target);
    target.listeners.get('pointerup')!();
    await settle();
    expect(created).toBe(1);
    expect(music.playing).toBe(false);
    sfx.play('encaixar');
    expect(sfx.log.map((shot) => shot.id)).toEqual(['encaixar']);
    expect(ctx().sources).toHaveLength(1);
  });

  test('com os efeitos desligados o toque nao cria nada e nada toca', async () => {
    const { sfx } = make({ [MUSIC_ENABLED_KEY]: '0', [SFX_ENABLED_KEY]: '0' });
    const target = fakeTarget();
    sfx.arm(target);
    target.listeners.get('pointerup')!();
    await settle();
    expect(created).toBe(0);
    expect(target.listeners.size).toBe(0);
    sfx.play('encaixar');
    sfx.clear(2);
    expect(sfx.log).toEqual([]);
  });

  test('cada som sai com sua velocidade e seu ganho, pelo no dos efeitos', async () => {
    const { sfx, ctx } = make();
    sfx.unlock();
    await settle();
    sfx.play('pegar');
    sfx.combo(2);
    sfx.clear(1, 0.3);
    expect(sfx.log.map((shot) => shot.id)).toEqual(['pegar', 'combo_marimba', 'combo_marimba', 'combo_marimba', 'combo_marimba', 'combo_marimba']);
    expect(sfx.log[0]).toEqual({ id: 'pegar', at: 10, rate: 1, gain: 1 });
    expect(sfx.log[1].rate).toBeCloseTo(1.1225, 4);
    expect(sfx.log.slice(2).map((shot) => shot.gain)).toEqual([0.8, 0.8, 0.8, 1]);
    [10.3, 10.375, 10.45, 10.525].forEach((at, i) => expect(sfx.log[2 + i].at).toBeCloseTo(at, 9));
    const sources = ctx().sources;
    expect(sources[0].startedAt).toBe(10);
    expect(sources[0].connected).toEqual([sfx.nodes.gain]);
    expect(sources[5].playbackRate.value).toBeCloseTo(2, 9);
    // o disparo com ganho proprio passa por um no so dele antes do no dos efeitos
    const own = sources[2].connected[0] as FakeNode;
    expect(own.gain.value).toBe(0.8);
    expect(own.connected).toEqual([sfx.nodes.gain]);
  });

  test('som pedido no primeiro toque, antes de o audio estar pronto, ainda toca; o que ficou velho e descartado', async () => {
    const { sfx } = make();
    sfx.play('pegar'); // o dedo levantou a peca: ainda nao houve toque que libere o audio
    clock = 1500;
    sfx.play('encaixar'); // a peca foi solta: o audio e liberado logo depois, no mesmo toque
    sfx.clear(1, 0.3);
    expect(sfx.log).toEqual([]);
    clock = 1540;
    sfx.unlock();
    await settle();
    expect(sfx.log.map((shot) => shot.id)).toEqual(['encaixar', 'combo_marimba', 'combo_marimba', 'combo_marimba', 'combo_marimba']);
    expect(sfx.log[0].at).toBe(10);
    // o arpejo continua marcado para 300 ms depois do pedido: faltam 260 ms
    expect(sfx.log[1].at).toBeCloseTo(10.26, 9);
    expect(SFX_LATE_LIMIT_S).toBeLessThan(1);
  });

  test('desligar corta o som pelo no dos efeitos sem mexer no da musica, e ligar de novo volta a tocar', async () => {
    const { music, sfx } = make();
    music.play();
    sfx.unlock();
    await settle();
    const gain = sfx.nodes.gain as unknown as FakeNode;
    const musicGain = music.nodes.gain as unknown as FakeNode;
    sfx.setEnabled(false);
    expect(gain.gain.targets).toEqual([0]);
    expect(musicGain.gain.targets).toEqual([]);
    expect(musicGain.gain.value).toBe(0.1);
    sfx.play('botao');
    expect(sfx.log).toEqual([]);
    sfx.setEnabled(true);
    expect(gain.gain.targets).toEqual([0, 1]);
    sfx.play('botao');
    expect(sfx.log.map((shot) => shot.id)).toEqual(['botao']);
  });

  test('com o audio suspenso (jogo em segundo plano) o som espera e nao forca o audio a voltar', async () => {
    const { sfx, ctx } = make();
    sfx.unlock();
    await settle();
    await ctx().suspend();
    sfx.play('laranjinha');
    await settle();
    expect(ctx().state).toBe('suspended');
    expect(sfx.log).toEqual([]);
    // voltou em tempo: toca
    clock = 100;
    await ctx().resume();
    for (const listener of ctx().listeners) listener();
    expect(sfx.log.map((shot) => shot.id)).toEqual(['laranjinha']);
  });

  test('som sem arquivo ou que nao decodifica nao para o jogo', async () => {
    const storage = fakeStorage();
    const music = new Music(musicConfig, storage);
    const sfx = new Sfx(music, { storage, files: new Map([['pegar', 'data:audio/mp4;base64,AAAA']]), now: () => clock });
    sfx.unlock();
    await settle();
    sfx.play('pegar');
    sfx.play('encaixar');
    sfx.play('nao_existe');
    expect(sfx.log.map((shot) => shot.id)).toEqual(['pegar']);
    expect(sfx.ready).toBe(false);
  });

  test('a festa pode ser parada no meio: o som some numa rampa curta e para', async () => {
    const { sfx, ctx } = make();
    sfx.unlock();
    await settle();
    sfx.play('festa', { paravel: true });
    const source = ctx().sources[0];
    const own = source.connected[0] as FakeNode;
    expect(own.connected).toEqual([sfx.nodes.gain]);
    expect(own.gain.value).toBe(1);
    sfx.parar('festa', 0.2);
    expect(own.gain.targets).toEqual([0]);
    expect(source.stoppedAt).toBeCloseTo(10.2, 9);
    // parado uma vez, nao para de novo; e quem nao esta tocando nao e parado
    source.stoppedAt = null;
    sfx.parar('festa');
    sfx.parar('botao');
    expect(source.stoppedAt).toBeNull();
  });

  test('o som que terminou sozinho sai da lista dos que podem ser parados', async () => {
    const { sfx, ctx } = make();
    sfx.unlock();
    await settle();
    sfx.play('festa', { paravel: true });
    const source = ctx().sources[0];
    source.onended?.();
    sfx.parar('festa');
    expect(source.stoppedAt).toBeNull();
  });
});
