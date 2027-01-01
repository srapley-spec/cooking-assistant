/** Swaps the names of people and groups for made-up ids, so that a model never sees one. */
import type { Household, Problem } from '@cooking-assistant/core';

export interface Pseudonyms {
  /** The made-up ids, for the model to choose from. */
  ids: string[];
  hide: (text: string) => string;
  /** Whether a name is anywhere in it, in its words or in an id such as "cake-for-robin". */
  usedIn: (value: unknown) => boolean;
  /** What is wrong with an answer that repeats a made-up id, which would mean nothing to a person. */
  repeatedIn: (answer: unknown) => Problem[];
  /** The person or group a made-up id stands for. */
  reveal: (id: string) => string | undefined;
}

/** Before anybody has been listed. */
export const NOBODY = { people: [], groups: [] };

const escaped = (name: string) => name.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every piece of text in a value as it was written, with the names of its fields. */
function textIn(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inside]) => [key, ...textIn(inside)]);
}

export function pseudonyms({ people, groups }: Pick<Household, 'people' | 'groups'>): Pseudonyms {
  const known = [
    ...people.map((person, index) => ({ ...person, alias: `person-${index + 1}` })),
    ...groups.map((group, index) => ({ ...group, alias: `group-${index + 1}` })),
  ];
  // Longest first, so that a group named after a person is not cut in half.
  const byLength = known.toSorted((one, other) => other.name.length - one.name.length);
  const hide = (text: string) =>
    byLength.reduce(
      (hidden, { name, alias }) =>
        hidden.replaceAll(new RegExp(`(?<![\\p{L}-])${escaped(name)}(?![\\p{L}-])`, 'giu'), alias),
      text,
    );
  return {
    ids: known.map(({ alias }) => alias),
    hide,
    // An id joins words with hyphens, but a name can have a hyphen of its own.
    usedIn: (value) =>
      textIn(value).some((text) =>
        [text, text.replaceAll('-', ' ')].some((words) => hide(words) !== words),
      ),
    repeatedIn: (answer) => {
      const text = textIn(answer).join('\n');
      return known
        .filter(({ alias }) => new RegExp(`\\b${alias}\\b`, 'i').test(text))
        .map(({ alias }) => ({ path: '', message: `says ${alias}. Leave out who it is for` }));
    },
    reveal: (id) => known.find(({ alias }) => alias === id)?.id,
  };
}
