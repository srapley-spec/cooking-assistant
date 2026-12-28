/** What the house may report, by the generic names agreed with it (docs/interfaces.md section 4). */
import house from '../config/house.json';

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
