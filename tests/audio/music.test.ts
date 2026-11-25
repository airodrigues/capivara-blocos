import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { MUSIC_DUCK, Music, MUSIC_ENABLED_KEY, loopPosition, musicEnabledFrom, parseMusicConfig, snapToSample } from '../../src/audio/music';
import musicaJson from '../../src/assets/audio/musica.json?raw';

const valid = { arquivo: 'musica.m4a', laco: { inicio_s: 0.5, fim_s: 80.490917 }, ganho: 0.3162 };

describe('leitura do musica.json', () => {
  test('le os pontos do laco e o ganho do arquivo copiado para o jogo', () => {
    const config = parseMusicConfig(JSON.parse(musicaJson));
    const original = JSON.parse(musicaJson) as { laco: { inicio_s: number; fim_s: number; duracao_s: number }; ganho: number; ganho_db: number };
    expect(config.loopStart).toBe(original.laco.inicio_s);
    expect(config.loopEnd).toBe(original.laco.fim_s);
    expect(config.gain).toBe(original.ganho);
    // o arquivo e coerente: fim - inicio = duracao, e o ganho bate com os decibeis anotados
    expect(config.loopEnd - config.loopStart).toBeCloseTo(original.laco.duracao_s, 6);
    expect(20 * Math.log10(config.gain)).toBeCloseTo(original.ganho_db, 2);
  });

  test('aceita o minimo necessario', () => {
    expect(parseMusicConfig(valid)).toEqual({ loopStart: 0.5, loopEnd: 80.490917, gain: 0.3162 });
  });

  test('recusa arquivo sem laco, com pontos trocados ou com ganho invalido', () => {
    expect(() => parseMusicConfig(null)).toThrow();
    expect(() => parseMusicConfig({ ganho: 0.3 })).toThrow();
    expect(() => parseMusicConfig({ ...valid, laco: { inicio_s: 80, fim_s: 0.5 } })).toThrow();
    expect(() => parseMusicConfig({ ...valid, laco: { inicio_s: 0.5, fim_s: 0.5 } })).toThrow();
    expect(() => parseMusicConfig({ ...valid, laco: { inicio_s: -1, fim_s: 80 } })).toThrow();
    expect(() => parseMusicConfig({ ...valid, laco: { inicio_s: '0.5', fim_s: 80 } })).toThrow();
    expect(() => parseMusicConfig({ ...valid, ganho: -0.1 })).toThrow();
    expect(() => parseMusicConfig({ ...valid, ganho: Number.NaN })).toThrow();
    expect(() => parseMusicConfig({ arquivo: 'musica.m4a', laco: valid.laco })).toThrow();
  });
});

describe('pontos do laco em amostras inteiras', () => {
  const file = parseMusicConfig(JSON.parse(musicaJson));
  const original = JSON.parse(musicaJson) as { laco: { amostras: number; taxa_hz: number } };

  test('na taxa do arquivo, o laco tem exatamente as amostras anotadas no musica.json', () => {
    const rate = original.laco.taxa_hz;
    const start = snapToSample(file.loopStart, rate) * rate;
    const end = snapToSample(file.loopEnd, rate) * rate;
    expect(Number.isInteger(start)).toBe(true);
    expect(Number.isInteger(end)).toBe(true);
    expect(end - start).toBe(original.laco.amostras);
  });

  test('em outra taxa de aparelho, o ajuste e de no maximo meia amostra', () => {
    for (const rate of [44100, 48000, 96000]) {
      for (const seconds of [file.loopStart, file.loopEnd]) {
        const snapped = snapToSample(seconds, rate);
        expect(Math.abs(snapped - seconds)).toBeLessThanOrEqual(0.5 / rate + 1e-12);
        expect(Math.abs(snapped * rate - Math.round(snapped * rate))).toBeLessThan(1e-6);
      }
    }
  });
});

describe('posicao dentro do laco', () => {
  const config = parseMusicConfig(valid);
  const length = config.loopEnd - config.loopStart;

  test('comeca no inicio do laco e anda com o relogio', () => {
    expect(loopPosition(config, 0)).toBe(0.5);
    expect(loopPosition(config, 10)).toBeCloseTo(10.5, 9);
  });

  test('ao chegar no fim volta para o inicio do laco, nao para o zero do arquivo', () => {
    expect(loopPosition(config, length - 0.001)).toBeCloseTo(config.loopEnd - 0.001, 9);
    expect(loopPosition(config, length)).toBeCloseTo(config.loopStart, 9);
    expect(loopPosition(config, length + 2)).toBeCloseTo(config.loopStart + 2, 9);
    expect(loopPosition(config, 5 * length + 3)).toBeCloseTo(config.loopStart + 3, 6);
  });

  test('quando a musica comeca no meio do laco, a primeira volta e mais curta', () => {
    const from = config.loopEnd - 3;
    expect(loopPosition(config, 0, from)).toBeCloseTo(from, 9);
    expect(loopPosition(config, 2, from)).toBeCloseTo(config.loopEnd - 1, 9);
    expect(loopPosition(config, 4, from)).toBeCloseTo(config.loopStart + 1, 9);
  });

  test('a posicao nunca sai do trecho do laco', () => {
    for (let t = 0; t < 400; t += 7.3) {
      const p = loopPosition(config, t);
      expect(p).toBeGreaterThanOrEqual(config.loopStart);
      expect(p).toBeLessThan(config.loopEnd);
    }
  });
});

describe('escolha do jogador: musica ligada ou desligada', () => {
  const config = parseMusicConfig(valid);
  const fakeStorage = (initial: Record<string, string> = {}) => {
    const data = new Map(Object.entries(initial));
    return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
  };

  test('sem nada guardado a musica fica ligada; so a escolha de desligar a desliga', () => {
    expect(musicEnabledFrom(null)).toBe(true);
    expect(musicEnabledFrom('1')).toBe(true);
    expect(musicEnabledFrom('qualquer coisa')).toBe(true);
    expect(musicEnabledFrom('0')).toBe(false);
  });

  test('comeca ligada e funciona sem armazenamento', () => {
    expect(new Music(config, fakeStorage()).enabled).toBe(true);
    const semArmazenamento = new Music(config, null);
    expect(semArmazenamento.enabled).toBe(true);
    semArmazenamento.setEnabled(false);
    expect(semArmazenamento.enabled).toBe(false);
  });

  test('desligar fica guardado e vale na proxima abertura do jogo', () => {
    const storage = fakeStorage();
    new Music(config, storage).setEnabled(false);
    expect(storage.data.get(MUSIC_ENABLED_KEY)).toBe('0');
    expect(new Music(config, storage).enabled).toBe(false);
  });

  test('ligar de novo tambem fica guardado', () => {
    const storage = fakeStorage({ [MUSIC_ENABLED_KEY]: '0' });
    const music = new Music(config, storage);
    expect(music.enabled).toBe(false);
    music.setEnabled(true); // fora do navegador nao ha audio: so a escolha muda
    expect(music.enabled).toBe(true);
    expect(new Music(config, storage).enabled).toBe(true);
  });

  describe('primeiro toque', () => {
    let created = 0;
    let suspends = 0;
    let resumes = 0;
    /** Falso quando o aparelho so deixa o audio voltar com um toque (acontece no iPhone). */
    let resumeWorks = true;
    let lastContext: FakeContext | null = null;
    class FakeContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      constructor() {
        created++;
        lastContext = this;
      }
      gains: { gain: { value: number; targets: number[] } }[] = [];
      createGain() {
        const node = {
          gain: { value: 1, targets: [] as number[], setTargetAtTime: (v: number) => void node.gain.targets.push(v) },
          connect: () => undefined,
        };
        this.gains.push(node);
        return node;
      }
      resume() {
        resumes++;
        if (resumeWorks) this.state = 'running';
        return Promise.resolve();
      }
      suspend() {
        suspends++;
        this.state = 'suspended';
        return Promise.resolve();
      }
      decodeAudioData() {
        return Promise.reject(new Error('sem audio no teste'));
      }
    }
    const fakeTarget = () => {
      const listeners = new Map<string, () => void>();
      return {
        listeners,
        addEventListener: (name: string, fn: () => void) => void listeners.set(name, fn),
        removeEventListener: (name: string) => void listeners.delete(name),
      };
    };

    /** A pagina: `hide()` e `show()` imitam o app indo para segundo plano e voltando. */
    const fakePage = () => {
      const listeners: (() => void)[] = [];
      const page = {
        hidden: false,
        addEventListener: (name: string, fn: () => void) => void (name === 'visibilitychange' && listeners.push(fn)),
        hide: () => {
          page.hidden = true;
          listeners.forEach((fn) => fn());
        },
        show: () => {
          page.hidden = false;
          listeners.forEach((fn) => fn());
        },
      };
      return page;
    };
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

    beforeEach(() => {
      created = 0;
      suspends = 0;
      resumes = 0;
      resumeWorks = true;
      lastContext = null;
      vi.stubGlobal('AudioContext', FakeContext);
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    test('antes do toque nenhum contexto de audio e criado; no toque, um so', () => {
      const target = fakeTarget();
      const music = new Music(config, fakeStorage());
      music.arm(target);
      expect(created).toBe(0);
      target.listeners.get('pointerup')!();
      target.listeners.get('click')?.();
      expect(created).toBe(1);
    });

    test('com a musica desligada, o toque nao cria contexto nem liga nada', () => {
      const target = fakeTarget();
      const music = new Music(config, fakeStorage({ [MUSIC_ENABLED_KEY]: '0' }));
      music.arm(target);
      target.listeners.get('pointerup')!();
      expect(created).toBe(0);
      expect(music.playing).toBe(false);
      expect(target.listeners.size).toBe(0);
    });

    test('ligar pela opcao depois de aberto desligado cria o contexto', () => {
      const music = new Music(config, fakeStorage({ [MUSIC_ENABLED_KEY]: '0' }));
      music.setEnabled(true);
      expect(created).toBe(1);
      music.setEnabled(false);
      expect(music.playing).toBe(false);
    });

    test('durante a festa a musica abaixa e depois volta; o mudo continua mandando', () => {
      const music = new Music(config, fakeStorage());
      music.setEnabled(true);
      const gain = lastContext!.gains[0].gain;
      expect(gain.value).toBe(config.gain);
      music.setDucked(true);
      expect(gain.targets).toEqual([config.gain * MUSIC_DUCK]);
      music.setMuted(true);
      expect(gain.targets.at(-1)).toBe(0);
      music.setMuted(false);
      expect(gain.targets.at(-1)).toBe(config.gain * MUSIC_DUCK);
      music.setDucked(false);
      expect(gain.targets.at(-1)).toBe(config.gain);
      expect(MUSIC_DUCK).toBeGreaterThan(0);
      expect(MUSIC_DUCK).toBeLessThan(0.5);
    });

    test('abaixar antes de o audio existir vale quando ele for criado', () => {
      const music = new Music(config, fakeStorage());
      music.setDucked(true);
      music.setEnabled(true);
      expect(lastContext!.gains[0].gain.value).toBe(config.gain * MUSIC_DUCK);
    });

    test('em segundo plano o audio para; ao voltar, continua', async () => {
      const target = fakeTarget();
      const page = fakePage();
      new Music(config, fakeStorage()).arm(target, page);
      target.listeners.get('pointerup')!();
      await settle();
      expect(target.listeners.size).toBe(0);

      page.hide();
      expect(suspends).toBe(1);
      expect(lastContext!.state).toBe('suspended');

      const before = resumes;
      page.show();
      await settle();
      expect(resumes).toBeGreaterThan(before);
      expect(lastContext!.state).toBe('running');
      expect(target.listeners.size).toBe(0);
    });

    test('se o aparelho nao deixa voltar sozinho, o proximo toque retoma', async () => {
      const target = fakeTarget();
      const page = fakePage();
      new Music(config, fakeStorage()).arm(target, page);
      target.listeners.get('pointerup')!();
      await settle();

      page.hide();
      resumeWorks = false;
      page.show();
      await settle();
      expect(lastContext!.state).toBe('suspended');
      expect(target.listeners.size).toBeGreaterThan(0);

      resumeWorks = true;
      target.listeners.get('pointerup')!();
      await settle();
      expect(lastContext!.state).toBe('running');
      expect(target.listeners.size).toBe(0);
      expect(created).toBe(1);
    });

    test('ir para segundo plano antes do primeiro toque nao cria contexto', () => {
      const target = fakeTarget();
      const page = fakePage();
      new Music(config, fakeStorage()).arm(target, page);
      page.hide();
      page.show();
      expect(created).toBe(0);
      expect(suspends).toBe(0);
    });
  });
});
