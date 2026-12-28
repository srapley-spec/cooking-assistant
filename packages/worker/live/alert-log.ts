export type AlertEvent = 'device-spoke' | 'speaker-spoke' | 'nudged' | 'pushed';

/** What was announced, when and by what. Kept so the timings can be tuned after a cook. */
export class AlertLog {
  readonly #sql: SqlStorage;

  constructor(sql: SqlStorage) {
    this.#sql = sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS alert_log (
      alert TEXT NOT NULL, event TEXT NOT NULL, at INTEGER NOT NULL, by TEXT,
      PRIMARY KEY (alert, event)) WITHOUT ROWID`);
  }

  /** The first report of each kind stands. */
  add(alert: string, event: AlertEvent, at: string, by: string | null = null) {
    this.#sql.exec(
      'INSERT OR IGNORE INTO alert_log (alert, event, at, by) VALUES (?, ?, ?, ?)',
      ...[alert, event, Date.parse(at), by],
    );
  }

  remove(alert: string, event: AlertEvent) {
    this.#sql.exec('DELETE FROM alert_log WHERE alert = ? AND event = ?', alert, event);
  }

  has(alert: string, event: AlertEvent): boolean {
    const found = this.#sql.exec(
      'SELECT 1 FROM alert_log WHERE alert = ? AND event = ?',
      ...[alert, event],
    );
    return found.toArray().length > 0;
  }

  /** What said it aloud first, or null. */
  spokenBy(alert: string): string | null {
    const [row] = this.#sql
      .exec<{ by: string }>(
        `SELECT by FROM alert_log
         WHERE alert = ? AND event IN ('device-spoke', 'speaker-spoke') ORDER BY at LIMIT 1`,
        alert,
      )
      .toArray();
    return row?.by ?? null;
  }
}
