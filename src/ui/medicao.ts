/**
 * A medicao do M1 (plano, "Metricas e criterios de decisao"): os eventos do jogo vao para o Worker do Banho
 * (`POST /eventos`) e saem como os cinco numeros em `npm run medicao`. Ver docs/superpowers/specs/2026-11-23-medicao-design.md.
 *
 * Sem DOM: o armazenamento, o relogio, o `fetch` e os ids entram por `MedicaoDeps`. Sem endereco de servidor
 * (`VITE_SERVIDOR`), nada e gravado nem enviado. Com a chave "Dados de uso" desligada, tambem nao.
 */
import { join, withTimeout, type Fetch } from './placar';

/** Os eventos que o servidor aceita. Os nomes seguem o estilo do Firebase, para o app do M2. */
export const EVENT_NAMES = [
  'primeira_abertura',
  'primeira_limpeza',
  'abertura',
  'sessao',
  'partida_inicio',
  'partida_fim',
  'reviver_oferecido',
  'reviver_aceito',
  'banho_inicio',
  'banho_fim',
  'banho_faixa',
  'compartilhar',
  'amigo',
  'compra',
  // o ranking do Classico (src/ui/ranking.ts)
  'ranking_aberto',
  'ranking_posicao',
  'ranking_recusa',
  'festa',
  'ajuda_aviso',
] as const;

export type EventName = (typeof EVENT_NAMES)[number];
export type EventData = Record<string, string | number | boolean>;

/** A chave "Dados de uso": `'0'` desliga; sem nada guardado, ligada. */
export const MEDICAO_KEY = 'capivara-blocos.medicao';
/** Os eventos que ainda nao chegaram ao servidor. */
const QUEUE_KEY = 'capivara-blocos.medicao-fila';
/** A sessao em andamento (ver `Session`). */
const SESSION_KEY = 'capivara-blocos.medicao-sessao';
/** A estreia deste aparelho: pendente (com o tempo ate a primeira limpeza), feita ou antiga (de antes da medicao). */
const DEBUT_KEY = 'capivara-blocos.medicao-estreia';
/** O tempo de cada partida recente, em ms contados. */
const MATCHES_KEY = 'capivara-blocos.medicao-partidas';
/** A ultima chave de cada evento que so sai uma vez por chave (ver `registrarUmaVez`). */
const ONCE_KEY = 'capivara-blocos.medicao-uma-vez';

/** Teto da fila no aparelho. */
const MAX_QUEUE = 500;
/** Eventos por envio. */
const BATCH = 100;
/** Escondido por mais que isso, a sessao acaba e a proxima volta comeca outra. */
const SESSION_GAP_MS = 5 * 60_000;
/** Um trecho sem toque conta no maximo isso. */
const IDLE_CAP_MS = 60_000;
/** Sessao com menos que isso contado nao e mandada. */
const MIN_SESSION_MS = 1000;
/** Quantas partidas recentes guardam o tempo. */
const MAX_MATCHES = 5;
/** Os eventos que o teto da fila nunca corta: sem eles o jogador sai dos numeros. */
const KEEP: readonly EventName[] = ['primeira_abertura', 'primeira_limpeza'];

export interface MedicaoDeps {
  /** O endereco do servidor; null sem `VITE_SERVIDOR`. */
  base: string | null;
  get(key: string): string | null;
  set(key: string, value: string | null): void;
  now(): number;
  fetch: Fetch;
  /** O codigo anonimo do jogador (o mesmo do placar). */
  player(): string;
  /** Um id novo para um evento (8 a 64 letras, numeros ou "-"). */
  randomId(): string;
  /** Os dados do evento `abertura` (no app Android, `{ app: true }`); sem nada, vai vazio. */
  abertura?: EventData;
}

interface QueuedEvent {
  id: string;
  name: EventName;
  time: number;
  data: EventData;
}

/** A sessao: quando comecou, o tempo contado, ate quando ja foi contado e o ultimo toque. Tudo em ms do relogio. */
interface Session {
  inicio: number;
  contado: number;
  marca: number;
  ultimoToque: number;
}

type Debut = { estado: 'pendente'; ms: number } | { estado: 'feita' } | { estado: 'antiga' };

/** O codigo de uma partida para os eventos: `classico-<semente>` ou `banho-<dia>`. */
export function partidaId(modo: 'classico' | 'banho', semente: number, dia: string | null): string {
  return modo === 'banho' && dia ? `banho-${dia}` : `${modo}-${semente}`;
}

/**
 * Os dados do evento `partida_fim`. `laranjas` e o "+N nesta partida" (as do tabuleiro e as do amigo repetido; as
 * missoes e o Banho pagam fora da partida): com ele o teste com pessoas confere a economia que o robo estimou.
 */
export function dadosDoFimDePartida(
  partida: string,
  game: { mode: 'classico' | 'banho'; score: number; moves: readonly unknown[]; oranges: number },
  segundos: number,
): EventData {
  return { partida, modo: game.mode, pontos: game.score, jogadas: game.moves.length, segundos, laranjas: game.oranges };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export class Medicao {
  readonly disponivel: boolean;
  private session: Session | null = null;
  private visible = true;
  private match: string | null = null;
  /** O envio em andamento: um de cada vez, e quem chama durante ele espera o mesmo. */
  private sending: Promise<void> | null = null;
  /** Pediram envio durante o envio: quando ele acabar, roda mais uma vez (o evento novo pode ter chegado depois). */
  private again = false;

  constructor(private readonly deps: MedicaoDeps) {
    this.disponivel = deps.base !== null;
  }

  get ligada(): boolean {
    return this.read(MEDICAO_KEY) !== '0';
  }

  private get ativa(): boolean {
    return this.disponivel && this.ligada;
  }

  /** Liga ou desliga "Dados de uso". Desligar apaga a fila, a sessao e os tempos; religar abre uma sessao nova. */
  setLigada(on: boolean): void {
    if (!this.disponivel) return;
    if (on) {
      this.write(MEDICAO_KEY, null);
      this.abrir(false);
      return;
    }
    this.write(MEDICAO_KEY, '0');
    for (const key of [QUEUE_KEY, SESSION_KEY, MATCHES_KEY]) this.write(key, null);
    this.session = null;
  }

  /**
   * O jogo abriu. Fecha (e manda) a sessao guardada que ficou para tras, ou continua a de menos de 5 min (a pagina
   * recarregada). `estreia`: o aparelho nunca viu a jogada guiada; so entao sai `primeira_abertura`, uma vez.
   */
  abrir(estreia: boolean): void {
    if (!this.ativa) return;
    const now = this.deps.now();
    this.visible = true;
    const stored = this.readSession();
    if (stored && !this.stale(stored, now)) {
      this.session = { ...stored, marca: now, ultimoToque: now };
      this.saveSession();
    } else {
      if (stored) this.closeSession(stored);
      this.startSession(now);
    }
    if (this.readDebut() === null) {
      this.write(DEBUT_KEY, JSON.stringify(estreia ? { estado: 'pendente', ms: 0 } : { estado: 'antiga' }));
      if (estreia) this.push('primeira_abertura', {}, now);
    }
    void this.enviar();
  }

  registrar(nome: EventName, dados: EventData = {}): void {
    if (!this.ativa) return;
    this.push(nome, dados, this.deps.now());
  }

  /** Registra `nome` so se a ultima vez foi com outra `chave` (o reviver oferecido de uma partida, por exemplo). */
  registrarUmaVez(nome: EventName, chave: string, dados: EventData = {}): void {
    if (!this.ativa) return;
    const once = this.readObject(ONCE_KEY);
    if (once[nome] === chave) return;
    once[nome] = chave;
    this.write(ONCE_KEY, JSON.stringify(once));
    this.registrar(nome, dados);
  }

  /** Uma fileira foi limpa. A primeira depois da estreia vira `primeira_limpeza`, com o tempo visivel ate ela. */
  limpou(): void {
    if (!this.ativa) return;
    this.count(this.deps.now());
    const debut = this.readDebut();
    if (debut?.estado !== 'pendente') return;
    this.write(DEBUT_KEY, JSON.stringify({ estado: 'feita' }));
    this.registrar('primeira_limpeza', { segundos: Math.round(debut.ms / 100) / 10 });
  }

  toque(): void {
    if (!this.ativa) return;
    const now = this.deps.now();
    // a aba ficou na frente sem toque por mais de 5 min (a noite toda, por exemplo): este toque e uma volta
    if (this.session && this.visible && now - this.session.ultimoToque > SESSION_GAP_MS) {
      this.count(now);
      this.closeSession(this.session);
      this.startSession(now);
      void this.enviar();
      return;
    }
    this.count(now);
    if (this.session) {
      this.session.ultimoToque = now;
      this.saveSession();
    }
  }

  /** A pagina voltou a aparecer. Depois de mais de 5 min escondida, a sessao anterior acaba e comeca outra. */
  visivel(): void {
    if (!this.ativa) return;
    const now = this.deps.now();
    if (this.visible) {
      this.count(now);
      return;
    }
    this.visible = true;
    // o guardado vale mais que a copia na memoria: outra aba pode ter continuado a sessao
    const session = this.readSession() ?? this.session;
    if (!session || this.stale(session, now)) {
      if (session) this.closeSession(session);
      this.startSession(now);
    } else {
      this.session = { ...session, marca: now, ultimoToque: now };
      this.saveSession();
    }
    void this.enviar();
  }

  /** A pagina foi escondida (ou esta saindo): conta o tempo ate aqui e manda a fila, com `keepalive`. */
  escondido(): void {
    if (!this.ativa) return;
    const now = this.deps.now();
    this.count(now);
    // um retrato da sessao: se a pessoa nao voltar, a ultima sessao dela nao se perde (as contas ficam com o maior
    // retrato de cada sessao, pelo `inicio`)
    if (this.session) this.closeSession(this.session, now);
    this.visible = false;
    void this.enviar(true);
  }

  /** Chamado a cada minuto: conta o tempo e manda a fila, se houver. */
  pulso(): void {
    if (!this.ativa) return;
    this.count(this.deps.now());
    if (this.readQueue().length > 0) void this.enviar();
  }

  /** A partida que esta na tela, cujo relogio anda (null: nenhuma). */
  naTela(partida: string | null): void {
    if (this.ativa) this.count(this.deps.now());
    this.match = partida;
  }

  /** O tempo contado da partida, em segundos inteiros (somado entre aberturas do jogo). */
  segundosDaPartida(partida: string): number {
    if (!this.ativa) return 0;
    this.count(this.deps.now());
    const ms = this.readObject(MATCHES_KEY)[partida];
    return typeof ms === 'number' ? Math.round(ms / 1000) : 0;
  }

  /**
   * Manda a fila em lotes, um envio de cada vez (chamar durante um envio devolve o mesmo, que segue ate a fila
   * acabar). 200 tira o lote; 400 ou 413 tambem (nunca vai entrar); o resto espera a proxima vez.
   */
  enviar(keepalive = false): Promise<void> {
    if (!this.ativa) return Promise.resolve();
    if (this.sending) {
      this.again = true;
      return this.sending;
    }
    this.sending = (async () => {
      do {
        this.again = false;
        await this.drain(keepalive);
      } while (this.again && this.ativa);
    })().finally(() => (this.sending = null));
    return this.sending;
  }

  private async drain(keepalive: boolean): Promise<void> {
    for (;;) {
      const batch = this.readQueue().slice(0, BATCH);
      if (batch.length === 0 || !this.ativa) return;
      let status: number;
      try {
        const body = JSON.stringify({ player: this.deps.player(), events: batch });
        const response = await withTimeout(this.deps.fetch, join(this.deps.base!, '/eventos'), {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body,
          keepalive,
        });
        status = response.status;
      } catch {
        return;
      }
      if (status !== 200 && status !== 400 && status !== 413) return;
      const sent = new Set(batch.map((e) => e.id));
      this.writeQueue(this.readQueue().filter((e) => !sent.has(e.id)));
      // o armazenamento nao gravou a fila menor: parar aqui, senao o mesmo lote iria de novo sem fim
      if (this.readQueue().some((e) => sent.has(e.id))) return;
    }
  }

  // ---------- relogio ----------

  /**
   * Soma o tempo visivel desde a ultima conta na sessao, na estreia pendente e na partida na tela. Um trecho sem
   * toque conta no maximo `IDLE_CAP_MS`. Escondido, nada anda.
   */
  private count(now: number): void {
    const session = this.session;
    if (!session || !this.visible) return;
    const until = Math.min(now, session.ultimoToque + IDLE_CAP_MS);
    const delta = Math.max(0, until - session.marca);
    session.marca = now;
    session.contado += delta;
    this.saveSession();
    if (delta === 0) return;
    const debut = this.readDebut();
    if (debut?.estado === 'pendente') this.write(DEBUT_KEY, JSON.stringify({ estado: 'pendente', ms: debut.ms + delta }));
    if (this.match) {
      const matches = this.readObject(MATCHES_KEY);
      const before = typeof matches[this.match] === 'number' ? (matches[this.match] as number) : 0;
      delete matches[this.match];
      matches[this.match] = before + delta;
      const keys = Object.keys(matches);
      for (const key of keys.slice(0, Math.max(0, keys.length - MAX_MATCHES))) delete matches[key];
      this.write(MATCHES_KEY, JSON.stringify(matches));
    }
  }

  private startSession(now: number): void {
    this.session = { inicio: now, contado: 0, marca: now, ultimoToque: now };
    this.saveSession();
    this.push('abertura', { ...this.deps.abertura }, now);
  }

  /**
   * Manda a sessao (acabada, ou um retrato dela ao esconder), com a hora da ultima vez que foi contada. Varios
   * eventos da mesma sessao tem o mesmo `inicio`; as contas ficam com o maior.
   */
  private closeSession(session: Session, time = session.marca): void {
    if (session.contado >= MIN_SESSION_MS) this.push('sessao', { segundos: Math.round(session.contado / 1000), inicio: session.inicio }, time);
  }

  /** A sessao acabou: mais de 5 min sem contar (escondida) ou sem toque (na frente, esquecida). */
  private stale(session: Session, now: number): boolean {
    return now - session.marca > SESSION_GAP_MS || now - session.ultimoToque > SESSION_GAP_MS;
  }

  // ---------- fila e armazenamento ----------

  private push(name: EventName, data: EventData, time: number): void {
    let queue = [...this.readQueue(), { id: this.deps.randomId(), name, time, data }];
    if (queue.length > MAX_QUEUE) {
      let excess = queue.length - MAX_QUEUE;
      queue = queue.filter((e) => {
        if (excess > 0 && !KEEP.includes(e.name)) {
          excess--;
          return false;
        }
        return true;
      });
    }
    this.writeQueue(queue);
  }

  private readQueue(): QueuedEvent[] {
    try {
      const v: unknown = JSON.parse(this.read(QUEUE_KEY) ?? '[]');
      return Array.isArray(v) ? (v as QueuedEvent[]) : [];
    } catch {
      return [];
    }
  }

  private writeQueue(queue: QueuedEvent[]): void {
    this.write(QUEUE_KEY, queue.length > 0 ? JSON.stringify(queue) : null);
  }

  private readSession(): Session | null {
    const v = this.readObject(SESSION_KEY);
    const ok = ['inicio', 'contado', 'marca', 'ultimoToque'].every((k) => typeof v[k] === 'number' && Number.isFinite(v[k]));
    return ok ? (v as unknown as Session) : null;
  }

  private saveSession(): void {
    if (this.session) this.write(SESSION_KEY, JSON.stringify(this.session));
  }

  private readDebut(): Debut | null {
    const v = this.readObject(DEBUT_KEY);
    if (v.estado === 'pendente') return { estado: 'pendente', ms: typeof v.ms === 'number' ? v.ms : 0 };
    if (v.estado === 'feita' || v.estado === 'antiga') return { estado: v.estado };
    return null;
  }

  private readObject(key: string): Record<string, unknown> {
    try {
      const v: unknown = JSON.parse(this.read(key) ?? '{}');
      return isObject(v) ? v : {};
    } catch {
      return {};
    }
  }

  private read(key: string): string | null {
    try {
      return this.deps.get(key);
    } catch {
      return null;
    }
  }

  private write(key: string, value: string | null): void {
    try {
      this.deps.set(key, value);
    } catch {
      /* sem armazenamento: a medicao segue so na memoria */
    }
  }
}
