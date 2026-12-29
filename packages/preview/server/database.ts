/** Cloudflare's two ways of asking for data, over a copy of SQLite that runs inside the page. */
import type { Database, SqlValue } from 'sql.js';

type Row = Record<string, SqlValue>;

function rowsOf(database: Database, sql: string, values: unknown[]): Row[] {
  const statement = database.prepare(sql, values as SqlValue[]);
  try {
    const rows: Row[] = [];
    while (statement.step()) rows.push(statement.getAsObject());
    return rows;
  } finally {
    statement.free();
  }
}

/** The part of a D1 statement the Worker uses. */
class Statement {
  private readonly database: Database;
  private readonly sql: string;
  private readonly values: unknown[];

  constructor(database: Database, sql: string, values: unknown[] = []) {
    this.database = database;
    this.sql = sql;
    this.values = values;
  }

  bind(...values: unknown[]): Statement {
    return new Statement(this.database, this.sql, values);
  }

  answer() {
    const results = rowsOf(this.database, this.sql, this.values);
    return { success: true, results, meta: { changes: this.database.getRowsModified() } };
  }

  run() {
    return Promise.resolve().then(() => this.answer());
  }

  all() {
    return this.run();
  }

  async first(): Promise<Row | null> {
    return (await this.run()).results[0] ?? null;
  }
}

/** All of them or none, as D1 promises. */
function runTogether(database: Database, statements: Statement[]) {
  database.run('BEGIN');
  try {
    const answers = statements.map((statement) => statement.answer());
    database.run('COMMIT');
    return answers;
  } catch (error) {
    database.run('ROLLBACK');
    throw error;
  }
}

export function asD1(database: Database): D1Database {
  const d1 = {
    prepare: (sql: string) => new Statement(database, sql),
    batch: (statements: Statement[]) =>
      Promise.resolve().then(() => runTogether(database, statements)),
  };
  return d1 as unknown as D1Database;
}

export function asSqlStorage(database: Database): SqlStorage {
  const storage = {
    exec(sql: string, ...values: unknown[]) {
      const rows = rowsOf(database, sql, values);
      return { toArray: () => rows };
    },
  };
  return storage as unknown as SqlStorage;
}
