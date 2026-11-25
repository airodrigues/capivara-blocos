/**
 * O ranking guardado no D1 (tabelas em migrations/0003_ranking.sql). Testado contra SQLite de verdade
 * (tests/servidor/sqlite.ts). As rotas (ranking.ts) so conhecem `RankingStore`.
 */

/** O pedaco do D1 que o ranking usa (escrito aqui para nao depender dos tipos da Cloudflare). */
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta?: { changes?: number } }>;
}
export interface D1Database {
  prepare(query: string): D1Statement;
  batch(statements: D1Statement[]): Promise<{ meta?: { changes?: number } }[]>;
}

/** Como ficou uma partida em `aceitar`: nova, ja aceita do mesmo jogador, ou ja aceita de outro. */
export interface Aceite {
  estado: 'nova' | 'mesma' | 'outra';
  /** Os periodos e a hora da primeira aceitacao (a partida conta neles, mesmo reenviada depois). */
  semana: string;
  ano: string;
  criado: string;
}

export interface RankingStore {
  /** Grava a partida de chave `chave`, ou devolve a que ja estava, com os periodos e a hora dela. */
  aceitar(chave: string, jogador: string, pontos: number, semana: string, ano: string, criado: string): Promise<Aceite>;
  apelidoDe(jogador: string): Promise<string | null>;
  /** O apelido do jogador: o novo, ou o que ele ja tinha; null se `apelido` e de outro jogador. */
  reservarApelido(jogador: string, apelido: string, criado: string): Promise<string | null>;
  /**
   * Guarda os pontos (com a semente e as jogadas da partida, para conferir depois) se passam o melhor do jogador no
   * periodo; verdadeiro quando passaram (ou e o primeiro).
   */
  guardarMelhor(periodo: string, jogador: string, pontos: number, criado: string, semente: number, jogadas: string): Promise<boolean>;
  /** A posicao do jogador no periodo (1 e o primeiro), ou null se ele nao jogou nele. */
  posicao(periodo: string, jogador: string): Promise<{ posicao: number; pontos: number } | null>;
  /** Os `n` primeiros do periodo, em ordem. */
  top(periodo: string, n: number): Promise<{ jogador: string; apelido: string; pontos: number }[]>;
}

export class D1Ranking implements RankingStore {
  constructor(private readonly db: D1Database) {}

  async aceitar(chave: string, jogador: string, pontos: number, semana: string, ano: string, criado: string): Promise<Aceite> {
    const r = await this.db
      .prepare('INSERT INTO ranking_partidas (chave, jogador, pontos, semana, ano, criado) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (chave) DO NOTHING')
      .bind(chave, jogador, pontos, semana, ano, criado)
      .run();
    if ((r.meta?.changes ?? 0) > 0) return { estado: 'nova', semana, ano, criado };
    const row = await this.db
      .prepare('SELECT jogador, semana, ano, criado FROM ranking_partidas WHERE chave = ?')
      .bind(chave)
      .first<{ jogador: string; semana: string; ano: string; criado: string }>();
    if (!row) throw new Error('ranking: partida sumiu entre gravar e ler');
    return { estado: row.jogador === jogador ? 'mesma' : 'outra', semana: row.semana, ano: row.ano, criado: row.criado };
  }

  async apelidoDe(jogador: string): Promise<string | null> {
    const row = await this.db.prepare('SELECT apelido FROM ranking_apelidos WHERE jogador = ?').bind(jogador).first<{ apelido: string }>();
    return row ? row.apelido : null;
  }

  async reservarApelido(jogador: string, apelido: string, criado: string): Promise<string | null> {
    await this.db
      .prepare('INSERT INTO ranking_apelidos (jogador, apelido, criado) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
      .bind(jogador, apelido, criado)
      .run();
    return this.apelidoDe(jogador);
  }

  async guardarMelhor(periodo: string, jogador: string, pontos: number, criado: string, semente: number, jogadas: string): Promise<boolean> {
    const r = await this.db
      .prepare(
        'INSERT INTO ranking_melhores (periodo, jogador, pontos, criado, semente, jogadas) VALUES (?, ?, ?, ?, ?, ?) ' +
          'ON CONFLICT (periodo, jogador) DO UPDATE SET pontos = excluded.pontos, criado = excluded.criado, ' +
          'semente = excluded.semente, jogadas = excluded.jogadas WHERE excluded.pontos > ranking_melhores.pontos',
      )
      .bind(periodo, jogador, pontos, criado, semente, jogadas)
      .run();
    return (r.meta?.changes ?? 0) > 0;
  }

  async posicao(periodo: string, jogador: string): Promise<{ posicao: number; pontos: number } | null> {
    const eu = await this.db
      .prepare('SELECT pontos, criado FROM ranking_melhores WHERE periodo = ? AND jogador = ?')
      .bind(periodo, jogador)
      .first<{ pontos: number; criado: string }>();
    if (!eu) return null;
    const row = await this.db
      .prepare(
        'SELECT COUNT(*) AS frente FROM ranking_melhores WHERE periodo = ? AND ' +
          '(pontos > ? OR (pontos = ? AND (criado < ? OR (criado = ? AND jogador < ?))))',
      )
      .bind(periodo, eu.pontos, eu.pontos, eu.criado, eu.criado, jogador)
      .first<{ frente: number }>();
    return { posicao: 1 + (row?.frente ?? 0), pontos: eu.pontos };
  }

  async top(periodo: string, n: number): Promise<{ jogador: string; apelido: string; pontos: number }[]> {
    const { results } = await this.db
      .prepare(
        'SELECT m.jogador AS jogador, a.apelido AS apelido, m.pontos AS pontos FROM ranking_melhores m ' +
          'JOIN ranking_apelidos a ON a.jogador = m.jogador WHERE m.periodo = ? ' +
          'ORDER BY m.pontos DESC, m.criado ASC, m.jogador ASC LIMIT ?',
      )
      .bind(periodo, n)
      .all<{ jogador: string; apelido: string; pontos: number }>();
    return results;
  }
}
