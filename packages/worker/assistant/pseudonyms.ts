/** Swaps the names of people and groups for made-up ids, so that a model never sees one. */
import type { Household } from '@cooking-assistant/core';

export interface Pseudonyms {
  /** The made-up ids, for the model to choose from. */
  ids: string[];
  hide: (text: string) => string;
  /** The person or group a made-up id stands for. */
  reveal: (id: string) => string | undefined;
}

/** Before anybody has been listed. */
export const NOBODY = { people: [], groups: [] };

const escaped = (name: string) => name.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function pseudonyms({ people, groups }: Pick<Household, 'people' | 'groups'>): Pseudonyms {
  const known = [
    ...people.map((person, index) => ({ ...person, alias: `person-${index + 1}` })),
    ...groups.map((group, index) => ({ ...group, alias: `group-${index + 1}` })),
  ];
  // Longest first, so that a group named after a person is not cut in half.
  const byLength = known.toSorted((one, other) => other.name.length - one.name.length);
  return {
    ids: known.map(({ alias }) => alias),
    hide: (text) =>
      byLength.reduce(
        (hidden, { name, alias }) =>
          hidden.replaceAll(
            new RegExp(`(?<![\\p{L}-])${escaped(name)}(?![\\p{L}-])`, 'giu'),
            alias,
          ),
        text,
      ),
    reveal: (id) => known.find(({ alias }) => alias === id)?.id,
  };
}
