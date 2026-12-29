import type { FrozenThing } from '@cooking-assistant/core';
import { places as suggested } from '../config/freezer.json';

/** The places already used, in order of name, then suggestions for the rest. */
export function placesFor(things: readonly Pick<FrozenThing, 'place'>[]): string[] {
  const used = [...new Set(things.map(({ place }) => place))].sort((a, b) => a.localeCompare(b));
  return [...new Set([...used, ...suggested])];
}
