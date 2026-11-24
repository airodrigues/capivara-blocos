/**
 * O Worker da Cloudflare: liga as rotas de regra.ts ao placar e aos eventos no D1 (tabelas em migrations/).
 * Localmente roda com `npm run servidor` (wrangler dev, D1 local, sem conta).
 */
import type { EventRow, Eventos } from './eventos';
import { handle, type Placar } from './regra';

/** O pedaco do D1 que o placar usa (escrito aqui para nao depender dos tipos da Cloudflare). */
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
}
interface D1Database {
  prepare(query: string): D1Statement;
  batch(statements: D1Statement[]): Promise<{ meta?: { changes?: number } }[]>;
}

interface Env {
  DB: D1Database;
}

export class D1Placar implements Placar {
  constructor(private readonly db: D1Database) {}

  async save(entry: { day: string; player: string; score: number; moves: string; at: string }): Promise<number> {
    await this.db
      .prepare('INSERT INTO banho_placar (dia, jogador, pontos, jogadas, criado) VALUES (?, ?, ?, ?, ?) ON CONFLICT (dia, jogador) DO NOTHING')
      .bind(entry.day, entry.player, entry.score, entry.moves, entry.at)
      .run();
    return (await this.find(entry.day, entry.player)) ?? entry.score;
  }

  async find(day: string, player: string): Promise<number | null> {
    const row = await this.db.prepare('SELECT pontos FROM banho_placar WHERE dia = ? AND jogador = ?').bind(day, player).first<{ pontos: number }>();
    return row ? row.pontos : null;
  }

  async count(day: string, score: number): Promise<{ total: number; lower: number }> {
    const row = await this.db
      .prepare('SELECT COUNT(*) AS total, COALESCE(SUM(pontos < ?), 0) AS lower FROM banho_placar WHERE dia = ?')
      .bind(score, day)
      .first<{ total: number; lower: number }>();
    return { total: row?.total ?? 0, lower: row?.lower ?? 0 };
  }
}

/** Os eventos da medicao: um lote vira um `batch` do D1; (jogador, id) repetido nao entra. */
export class D1Eventos implements Eventos {
  constructor(private readonly db: D1Database) {}

  async save(rows: EventRow[]): Promise<number> {
    if (rows.length === 0) return 0;
    const insert = 'INSERT INTO eventos (jogador, id, nome, dados, hora, chegada, dia) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (jogador, id) DO NOTHING';
    const results = await this.db.batch(rows.map((r) => this.db.prepare(insert).bind(r.player, r.id, r.name, r.data, r.time, r.arrived, r.day)));
    return results.reduce((sum, r) => sum + (r.meta?.changes ?? 0), 0);
  }
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, new D1Placar(env.DB), new Date(), new D1Eventos(env.DB));
  },
};
