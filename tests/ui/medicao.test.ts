import { describe, expect, test } from 'vitest';
import { MEDICAO_KEY, Medicao, dadosDoFimDePartida, partidaId, type MedicaoDeps } from '../../src/ui/medicao';

const PLAYER = '0123456789abcdef0123456789abcdef';
const FILA = 'capivara-blocos.medicao-fila';
const SEC = 1000;
const MIN = 60 * SEC;

interface Sent {
  name: string;
  time: number;
  data: Record<string, unknown>;
  id: string;
}

/** Armazenamento, relogio e `fetch` de mentira. `status` muda a resposta; `offline` faz o `fetch` falhar. */
function setup(opts: { base?: string | null; store?: Map<string, string>; throwing?: boolean; abertura?: Record<string, string | number | boolean> } = {}) {
  const store = opts.store ?? new Map<string, string>();
  const env = {
    t: Date.UTC(2026, 10, 23, 15),
    status: 200,
    offline: false,
    calls: [] as { url: string; init: RequestInit; body: { player: string; events: Sent[] } }[],
    n: 0,
  };
  const deps: MedicaoDeps = {
    base: opts.base === undefined ? 'http://127.0.0.1:8787/' : opts.base,
    get: (k) => {
      if (opts.throwing) throw new Error('armazenamento bloqueado');
      return store.get(k) ?? null;
    },
    set: (k, v) => {
      if (opts.throwing) throw new Error('armazenamento cheio');
      if (v === null) store.delete(k);
      else store.set(k, v);
    },
    now: () => env.t,
    fetch: async (url, init) => {
      env.calls.push({ url, init: init!, body: JSON.parse(String(init!.body)) });
      if (env.offline) throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify({ gravados: 1 }), { status: env.status });
    },
    player: () => PLAYER,
    randomId: () => `evento-${String(++env.n).padStart(6, '0')}`,
    ...(opts.abertura ? { abertura: opts.abertura } : {}),
  };
  const m = new Medicao(deps);
  const advance = (ms: number) => (env.t += ms);
  // duas instancias (duas abas) podem mandar o mesmo evento; o servidor guarda um so por id
  const sent = () => [...new Map(env.calls.flatMap((c) => c.body.events).map((e) => [e.id, e])).values()];
  const names = () => sent().map((e) => e.name);
  const queue = (): Sent[] => JSON.parse(store.get(FILA) ?? '[]');
  return { m, deps, store, env, advance, sent, names, queue, settle };
}

/** Deixa os envios em andamento terminarem. */
const settle = async () => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
};

describe('partidaId', () => {
  test('modo e semente, ou o dia no Banho', () => {
    expect(partidaId('classico', 123456, null)).toBe('classico-123456');
    expect(partidaId('banho', 99, '2026-11-23')).toBe('banho-2026-11-23');
  });
});

describe('a medicao', () => {
  test('sem base: nada no armazenamento e nenhum fetch', async () => {
    const { m, store, env, advance } = setup({ base: null });
    expect(m.disponivel).toBe(false);
    m.abrir(true);
    m.naTela('classico-1');
    m.toque();
    advance(10 * SEC);
    m.limpou();
    m.registrar('compra', { item: 'troca', preco: 30 });
    m.registrarUmaVez('reviver_oferecido', 'classico-1');
    m.escondido();
    m.visivel();
    m.pulso();
    m.setLigada(false);
    await m.enviar();
    await settle();
    expect(store.size).toBe(0);
    expect(env.calls).toHaveLength(0);
  });

  test('abrir com estreia registra primeira_abertura e abertura e envia um lote com player e events', async () => {
    const { m, env, names, queue } = setup();
    m.abrir(true);
    await settle();
    expect(env.calls).toHaveLength(1);
    expect(env.calls[0].url).toBe('http://127.0.0.1:8787/eventos');
    expect(env.calls[0].init.method).toBe('POST');
    expect((env.calls[0].init.headers as Record<string, string>)['Content-Type']).toBe('text/plain');
    expect(env.calls[0].body.player).toBe(PLAYER);
    expect(names().sort()).toEqual(['abertura', 'primeira_abertura']);
    expect(env.calls[0].body.events[0]).toMatchObject({ time: env.t, data: {} });
    expect(queue()).toEqual([]);
  });

  test('no app, a abertura leva app: true; no navegador, vai sem dados', async () => {
    const app = setup({ abertura: { app: true } });
    app.m.abrir(false);
    await app.settle();
    expect(app.sent().find((e) => e.name === 'abertura')?.data).toEqual({ app: true });
    const web = setup();
    web.m.abrir(false);
    await web.settle();
    expect(web.sent().find((e) => e.name === 'abertura')?.data).toEqual({});
  });

  test('abrir sem estreia nao registra primeira_abertura; abrir de novo nao repete', async () => {
    const a = setup();
    a.m.abrir(false);
    await settle();
    expect(a.names()).toEqual(['abertura']);

    const b = setup();
    b.m.abrir(true);
    await settle();
    b.advance(10 * MIN);
    new Medicao(b.deps).abrir(true);
    await settle();
    expect(b.names().filter((n) => n === 'primeira_abertura')).toHaveLength(1);
    expect(b.names().filter((n) => n === 'abertura')).toHaveLength(2);
  });

  test('primeira_limpeza conta so o tempo visivel: 10 s visivel, 60 s escondido, 5 s visivel', async () => {
    const { m, advance, sent } = setup();
    m.abrir(true);
    advance(10 * SEC);
    m.escondido();
    advance(60 * SEC);
    m.visivel();
    advance(5 * SEC);
    m.limpou();
    m.limpou();
    await m.enviar();
    const limpezas = sent().filter((e) => e.name === 'primeira_limpeza');
    expect(limpezas).toHaveLength(1);
    expect(limpezas[0].data).toEqual({ segundos: 15 });
  });

  test('primeira_limpeza sem estreia nao sai', async () => {
    const { m, advance, names } = setup();
    m.abrir(false);
    advance(3 * SEC);
    m.limpou();
    await m.enviar();
    expect(names()).not.toContain('primeira_limpeza');
  });

  test('sessao: trecho de 5 min sem toque conta 60 s', async () => {
    const { m, advance, sent } = setup();
    m.abrir(false);
    advance(20 * SEC);
    m.toque();
    advance(5 * MIN);
    m.escondido();
    advance(6 * MIN);
    m.visivel();
    await m.enviar();
    const sessao = sent().find((e) => e.name === 'sessao')!;
    expect(sessao.data).toMatchObject({ segundos: 80 });
  });

  test('sessao: escondida 4 min e volta e a mesma; 6 min fecha com o tempo ate esconder e abre outra', async () => {
    const { m, advance, sent, names } = setup();
    const start = Date.UTC(2026, 10, 23, 15);
    m.abrir(false);
    advance(30 * SEC);
    m.escondido();
    advance(4 * MIN);
    m.visivel();
    advance(20 * SEC);
    m.escondido();
    await settle();
    // so retratos da mesma sessao ate aqui: um por esconder, o mesmo inicio
    expect(sent().filter((e) => e.name === 'sessao').map((e) => e.data)).toEqual([
      { segundos: 30, inicio: start },
      { segundos: 50, inicio: start },
    ]);
    const hiddenAt = start + 30 * SEC + 4 * MIN + 20 * SEC;
    advance(6 * MIN);
    m.visivel();
    await m.enviar();
    const fechada = sent().filter((e) => e.name === 'sessao').at(-1)!;
    expect(fechada.data).toEqual({ segundos: 50, inicio: start });
    expect(fechada.time).toBe(hiddenAt);
    expect(names().filter((n) => n === 'abertura')).toHaveLength(2);
  });

  test('sessao guardada sem pagehide e mandada no proximo abrir com o tempo ate a ultima marca', async () => {
    const a = setup();
    a.m.abrir(false);
    a.advance(40 * SEC);
    a.m.toque();
    a.advance(2 * SEC);
    a.m.pulso();
    // a aba morre aqui, sem escondido(); o jogo e aberto de novo 2 horas depois
    a.advance(2 * 60 * MIN);
    new Medicao(a.deps).abrir(false);
    await settle();
    const sessao = a.sent().find((e) => e.name === 'sessao')!;
    expect(sessao.data).toMatchObject({ segundos: 42 });
  });

  test('recarregar a pagina em menos de 5 min continua a mesma sessao', async () => {
    const a = setup();
    a.m.abrir(false);
    a.advance(40 * SEC);
    a.m.escondido();
    a.advance(10 * SEC);
    new Medicao(a.deps).abrir(false);
    await settle();
    expect(a.names().filter((n) => n === 'abertura')).toHaveLength(1);
    // so o retrato do esconder, da mesma sessao
    expect(a.sent().filter((e) => e.name === 'sessao').map((e) => e.data)).toEqual([{ segundos: 40, inicio: Date.UTC(2026, 10, 23, 15) }]);
  });

  test('sessao com menos de 1 s nao e mandada', async () => {
    const { m, advance, names } = setup();
    m.abrir(false);
    advance(500);
    m.escondido();
    advance(10 * MIN);
    m.visivel();
    await m.enviar();
    expect(names()).not.toContain('sessao');
  });

  test('duracao da partida continua apos reabrir e so anda com ela na tela', () => {
    const a = setup();
    a.m.abrir(false);
    a.m.naTela('classico-1');
    a.advance(30 * SEC);
    a.m.naTela('banho-2026-11-23');
    a.advance(20 * SEC);
    a.m.escondido();
    a.advance(3 * 60 * MIN);
    const m2 = new Medicao(a.deps);
    m2.abrir(false);
    m2.naTela('classico-1');
    a.advance(15 * SEC);
    expect(m2.segundosDaPartida('classico-1')).toBe(45);
    expect(m2.segundosDaPartida('banho-2026-11-23')).toBe(20);
    expect(m2.segundosDaPartida('classico-9')).toBe(0);
  });

  test('registrarUmaVez nao repete a mesma chave, mesmo depois de reabrir', async () => {
    const a = setup();
    a.m.abrir(false);
    a.m.registrarUmaVez('reviver_oferecido', 'classico-1', { partida: 'classico-1' });
    a.m.registrarUmaVez('reviver_oferecido', 'classico-1', { partida: 'classico-1' });
    await a.m.enviar();
    await settle();
    const m2 = new Medicao(a.deps);
    m2.abrir(false);
    m2.registrarUmaVez('reviver_oferecido', 'classico-1');
    m2.registrarUmaVez('reviver_oferecido', 'classico-2');
    await m2.enviar();
    await settle();
    expect(a.sent().filter((e) => e.name === 'reviver_oferecido').map((e) => e.data)).toEqual([{ partida: 'classico-1' }, {}]);
  });

  test('fila: 503 e erro de rede mantem; 400 tira o lote; 250 eventos vao em 3 lotes', async () => {
    const a = setup();
    a.env.status = 503;
    a.m.abrir(false);
    await settle();
    expect(a.queue().map((e) => e.name)).toEqual(['abertura']);
    a.env.status = 200;
    a.env.offline = true;
    await a.m.enviar();
    expect(a.queue()).toHaveLength(1);
    a.env.offline = false;
    a.env.status = 400;
    await a.m.enviar();
    expect(a.queue()).toHaveLength(0);

    a.env.status = 200;
    a.env.calls.length = 0;
    for (let i = 0; i < 250; i++) a.m.registrar('amigo', { amigo: 'sapo', novo: false });
    await a.m.enviar();
    expect(a.env.calls.map((c) => c.body.events.length)).toEqual([100, 100, 50]);
    expect(a.queue()).toHaveLength(0);
  });

  test('um envio de cada vez', async () => {
    const a = setup();
    a.m.abrir(false);
    void a.m.enviar();
    void a.m.enviar();
    await settle();
    expect(a.env.calls).toHaveLength(1);
  });

  test('fila no teto de 500 corta os mais antigos menos primeira_abertura e primeira_limpeza', async () => {
    const a = setup();
    a.env.offline = true;
    a.m.abrir(true);
    a.advance(5 * SEC);
    a.m.limpou();
    for (let i = 0; i < 600; i++) a.m.registrar('compra', { item: 'troca', preco: i });
    await settle();
    const q = a.queue();
    expect(q).toHaveLength(500);
    expect(q.filter((e) => e.name === 'primeira_abertura')).toHaveLength(1);
    expect(q.filter((e) => e.name === 'primeira_limpeza')).toHaveLength(1);
    expect(q.find((e) => e.name === 'abertura')).toBeUndefined();
    expect(q[q.length - 1].data).toEqual({ item: 'troca', preco: 599 });
  });

  test('chave desligada: registrar nao guarda, fila apagada, nenhum fetch; religar abre sessao sem primeira_abertura', async () => {
    const a = setup();
    a.env.offline = true;
    a.m.abrir(true);
    await settle();
    expect(a.m.ligada).toBe(true);
    a.m.setLigada(false);
    expect(a.m.ligada).toBe(false);
    expect(a.store.get(MEDICAO_KEY)).toBe('0');
    expect(a.queue()).toEqual([]);
    a.env.offline = false;
    a.env.calls.length = 0;
    a.m.registrar('compra', { item: 'troca', preco: 30 });
    a.m.escondido();
    a.m.pulso();
    await a.m.enviar();
    expect(a.env.calls).toHaveLength(0);
    expect(a.queue()).toEqual([]);

    // desligada continua desligada ao abrir de novo
    const m2 = new Medicao(a.deps);
    m2.abrir(true);
    await settle();
    expect(a.env.calls).toHaveLength(0);

    m2.setLigada(true);
    await settle();
    expect(a.names()).toEqual(['abertura']);
  });

  test('revisao: esconder manda um retrato da sessao, para a ultima sessao de quem nao volta nao se perder', async () => {
    const { m, advance, sent } = setup();
    const start = Date.UTC(2026, 10, 23, 15);
    m.abrir(false);
    advance(30 * SEC);
    m.escondido();
    await settle();
    const retratos = sent().filter((e) => e.name === 'sessao');
    expect(retratos).toHaveLength(1);
    expect(retratos[0].data).toEqual({ segundos: 30, inicio: start });
  });

  test('revisao: aba visivel sem toque por mais de 5 min: o proximo toque fecha a sessao e abre outra', async () => {
    const { m, advance, sent, names } = setup();
    m.abrir(false);
    advance(20 * SEC);
    m.toque();
    // a noite inteira com a aba na frente, sem toque; o pulso continua andando
    for (let i = 0; i < 600; i++) {
      advance(MIN);
      m.pulso();
    }
    m.toque();
    await m.enviar();
    await settle();
    expect(names().filter((n) => n === 'abertura')).toHaveLength(2);
    expect(sent().find((e) => e.name === 'sessao')!.data).toMatchObject({ segundos: 80 });
  });

  test('revisao: duas abas: ao voltar, a aba fecha a sessao guardada (a da outra), nao a copia velha dela', async () => {
    const a = setup();
    a.m.abrir(false);
    a.advance(10 * SEC);
    a.m.escondido();
    // outra aba continua a mesma sessao e joga mais 40 s
    const b = new Medicao(a.deps);
    b.abrir(false);
    a.advance(40 * SEC);
    b.escondido();
    a.advance(6 * MIN);
    a.m.visivel();
    await a.m.enviar();
    await settle();
    const maior = Math.max(...a.sent().filter((e) => e.name === 'sessao').map((e) => e.data.segundos as number));
    expect(maior).toBe(50);
  });

  test('revisao: armazenamento que le mas nao grava a fila nao faz o envio repetir sem fim', async () => {
    const store = new Map<string, string>();
    const fila = Array.from({ length: 150 }, (_, i) => ({ id: `evento-${String(i).padStart(6, '0')}`, name: 'amigo', time: 1, data: {} }));
    store.set(FILA, JSON.stringify(fila));
    const a = setup({ store });
    const set = a.deps.set;
    a.deps.set = (k, v) => {
      if (k === FILA && v !== null) throw new Error('armazenamento cheio');
      set(k, v);
    };
    const m = new Medicao(a.deps);
    await m.enviar();
    expect(a.env.calls.length).toBeLessThanOrEqual(2);
  });

  test('armazenamento que lanca erro nao derruba nada', async () => {
    const { m, advance } = setup({ throwing: true });
    expect(() => {
      m.abrir(true);
      m.naTela('classico-1');
      advance(SEC);
      m.toque();
      m.limpou();
      m.registrar('amigo', { amigo: 'sapo', novo: true });
      m.registrarUmaVez('banho_faixa', '2026-11-23');
      m.escondido();
      m.visivel();
      m.pulso();
      m.setLigada(false);
      m.segundosDaPartida('classico-1');
    }).not.toThrow();
    await settle();
  });
});

describe('dadosDoFimDePartida', () => {
  test('o fim de partida leva as laranjinhas da partida', () => {
    const game = { mode: 'classico' as const, score: 4210, moves: [{}, {}, {}], oranges: 7 };
    expect(dadosDoFimDePartida('classico-5', game, 95)).toEqual({ partida: 'classico-5', modo: 'classico', pontos: 4210, jogadas: 3, segundos: 95, laranjas: 7 });
  });
});
