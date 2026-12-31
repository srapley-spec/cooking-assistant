import type { OvenState } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { probeSource } from './house.ts';
import { isAfter, MINUTE } from './time.ts';

export interface Reading {
  source: string;
  kind: 'core-temperature' | 'ambient-temperature' | 'oven';
  at: string;
  value?: number | undefined;
  setting?: string | undefined;
  /** What an oven is set to. */
  temperature?: number | undefined;
  /** How hot an oven is inside. */
  measured?: number | undefined;
  state?: 'on' | 'off' | undefined;
  /** Read off a thermometer and typed in by a person, not sent by the house. */
  typed?: true;
}

export interface Point {
  at: string;
  value: number;
}

export interface MeasuredPoint extends Point {
  typed?: true;
}

/** A temperature a person read off a thermometer. */
export function readOff(probe: number, value: number, at: string): Reading {
  const source = probeSource(probe);
  if (!source) throw new ApiError('invalid', 'There is no probe with that number.');
  return { source, kind: 'core-temperature', value, at, typed: true };
}

interface Row extends Record<string, SqlStorageValue> {
  at: number;
  body: string;
}
const isoTime = (milliseconds: number) => new Date(milliseconds).toISOString();

/** The readings of one cook. Repeats and late arrivals are harmless: each has one place by time. */
export class ReadingStore {
  readonly #sql: SqlStorage;

  constructor(sql: SqlStorage) {
    this.#sql = sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS readings (
      source TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, body TEXT NOT NULL,
      PRIMARY KEY (source, kind, at)) WITHOUT ROWID`);
  }

  add(readings: Reading[]) {
    for (const { source, kind, at, ...body } of readings) {
      this.#sql.exec(
        'INSERT OR IGNORE INTO readings (source, kind, at, body) VALUES (?, ?, ?, ?)',
        ...[source, kind, Date.parse(at), JSON.stringify(body)],
      );
    }
  }

  /** Core temperatures of one probe since a time, oldest first. */
  curve(probe: number, since: string): MeasuredPoint[] {
    const rows = this.#sql.exec<Row>(
      `SELECT at, body FROM readings
       WHERE source = ? AND kind = 'core-temperature' AND at >= ? ORDER BY at`,
      ...[probeSource(probe) ?? '', Date.parse(since)],
    );
    return rows.toArray().map(({ at, body }) => {
      const { value, typed } = JSON.parse(body) as MeasuredPoint;
      return { at: isoTime(at), value, ...(typed && { typed }) };
    });
  }

  /** The last reading of each minute, between two times. Enough for a plot of a long roast. */
  thinned(probe: number, since: string, until: string): Point[] {
    const minutes = new Map<number, Point>();
    for (const { at, value } of this.curve(probe, since)) {
      if (isAfter(at, until)) break;
      minutes.set(Math.floor(Date.parse(at) / MINUTE), { at, value });
    }
    return [...minutes.values()];
  }

  /** What an oven last said, unless that was before `since`: an old reading says nothing now. */
  oven(id: string, since: string): OvenState['reported'] {
    const [row] = this.#sql
      .exec<Row>(
        `SELECT at, body FROM readings
         WHERE source = ? AND kind = 'oven' AND at >= ? ORDER BY at DESC LIMIT 1`,
        ...[id, Date.parse(since)],
      )
      .toArray();
    if (!row) return null;
    const { setting, temperature, measured, state } = JSON.parse(row.body) as Reading;
    return {
      ...(setting !== undefined && { mode: setting }),
      ...(temperature !== undefined && { temperature }),
      ...(measured !== undefined && { measured }),
      on: state !== 'off',
      at: isoTime(row.at),
    };
  }
}
