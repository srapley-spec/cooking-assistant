/** What the house may report, by the generic names agreed with it (docs/interfaces.md section 4). */
import { nudgeHouse } from '../adapters/house.ts';
import house from '../config/house.json';
import live from '../config/live.json';
import type { Env } from '../env.ts';
import type { Reading } from './readings.ts';
import { isAfter, later, SECOND } from './time.ts';

type Source = { kind: 'probe'; number: number } | { kind: 'oven' };
const SOURCES = new Map(Object.entries(house.sources) as [string, Source][]);

export const OVENS = [...SOURCES].filter(([, { kind }]) => kind === 'oven').map(([name]) => name);

export function probeSource(number: number): string | undefined {
  return [...SOURCES].find(
    ([, source]) => source.kind === 'probe' && source.number === number,
  )?.[0];
}

/** False for a name this app does not know, or one reporting the wrong kind of thing. */
export function isKnownSource({ source, kind }: { source: string; kind: string }): boolean {
  const known = SOURCES.get(source);
  return known !== undefined && (known.kind === 'oven') === (kind === 'oven');
}

/** What can be kept of a report: known names, and nothing from the future. */
export function usableReadings(readings: Reading[], now: string): Reading[] {
  const latest = later(now, live.clockToleranceSeconds * SECOND);
  return readings.filter((item) => isKnownSource(item) && !isAfter(item.at, latest));
}

/** Tells a house that a cook at home began or ended, so that it starts, or stops, sending readings. */
export function tellHouse(
  ctx: Pick<DurableObjectState, 'waitUntil'>,
  env: Env,
  { mode }: { mode: 'home' | 'away' },
): void {
  if (mode === 'home') ctx.waitUntil(nudgeHouse(env));
}
