/// <reference types="node" />
/**
 * Um D1 de teste: `node:sqlite` em memoria com todas as migracoes de servidor/migrations/ aplicadas, atras da parte
 * da interface do D1 que o servidor usa (`prepare`, `bind`, `first`, `all`, `run`, `batch`).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { D1Database, D1Statement } from '../../servidor/src/rankingD1';

const MIGRACOES = resolve(__dirname, '../../servidor/migrations');

class Comando implements D1Statement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly valores: unknown[] = []) {}

  bind(...values: unknown[]): D1Statement {
    return new Comando(this.db, this.sql, values);
  }

  private preparado() {
    return this.db.prepare(this.sql);
  }

  async first<T>(): Promise<T | null> {
    const row = this.preparado().get(...(this.valores as never[]));
    return (row ?? null) as T | null;
  }

  async all<T>(): Promise<{ results: T[] }> {
    return { results: this.preparado().all(...(this.valores as never[])) as T[] };
  }

  async run(): Promise<{ meta: { changes: number } }> {
    const r = this.preparado().run(...(this.valores as never[]));
    return { meta: { changes: Number(r.changes) } };
  }
}

export function bancoDeTeste(): D1Database {
  const db = new DatabaseSync(':memory:');
  for (const arquivo of readdirSync(MIGRACOES).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(readFileSync(join(MIGRACOES, arquivo), 'utf8'));
  }
  return {
    prepare: (sql: string) => new Comando(db, sql),
    async batch(statements: D1Statement[]) {
      const out: { meta?: { changes?: number } }[] = [];
      for (const s of statements) out.push(await s.run());
      return out;
    },
  };
}
