/** Who eats at home and what each of them cannot have, for a chat: it is told by name (D784). */
import { usuallyEats, type Coming, type Household } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { NOBODY, pseudonyms } from '../assistant/pseudonyms.ts';
import type { Env } from '../env.ts';
import { getHousehold } from '../store/household.ts';

export interface Eater {
  name: string;
  /** Whether they are taken to be eating when nobody says who is. */
  usuallyEats: boolean;
  /** The other people in it, for a group. */
  members?: string[];
  cannotHave: string[];
  /** Diets it has to suit, such as vegetarian. */
  hasToBe: string[];
}

export function peopleAtHome(household: Household | null): Eater[] {
  if (!household) return [];
  const { people, groups, needs } = household;
  const nameOf = (id: string) => people.find((person) => person.id === id)?.name ?? id;
  const needsOf = (id: string) => {
    const own = needs.filter(({ who }) => who === id);
    return {
      cannotHave: own.flatMap(({ avoid = [] }) => avoid),
      hasToBe: own.flatMap(({ diet = [] }) => diet),
    };
  };
  return [
    ...people.map((person) => ({
      ...{ name: person.name, usuallyEats: usuallyEats(person) },
      ...needsOf(person.id),
    })),
    ...groups.map(({ id, name, members }) => ({
      ...{ name, usuallyEats: false, members: members.map(nameOf) },
      ...needsOf(id),
    })),
  ];
}

const isNamed = (wanted: string, { name }: { name: string }): boolean =>
  name.toLowerCase() === wanted.trim().toLowerCase();

/** The people a chat named. Nobody named is whoever usually eats here. */
export function comingFrom(household: Household | null, names: string[]): Coming | undefined {
  if (names.length === 0) return undefined;
  const known = household ? [...household.people, ...household.groups] : [];
  const found = names.map((wanted) => known.find((one) => isNamed(wanted, one)));
  const missing = names.filter((_, index) => found[index] === undefined);
  if (missing.length > 0) {
    const message = `${missing.join(', ')}: not in People. Leave them out, and keep to what they cannot have`;
    throw new ApiError('invalid', 'Nothing was sent to the app.', [{ path: 'eating', message }]);
  }
  return { ids: [...new Set(found.flatMap((one) => one?.id ?? []))], others: 0 };
}

/**
 * Saved recipes are public, so a change to one that says who it is for is sent back. One that only
 * takes something out can go ahead, or a name already there could not be removed.
 */
export async function refuseNames(
  env: Env,
  changes: { path: string; value: unknown }[],
): Promise<void> {
  const { usedIn } = pseudonyms((await getHousehold(env)).household ?? NOBODY);
  const errors = changes.flatMap(({ path, value }, index) => {
    const message = 'this uses a name that is in People. Leave out who it is for, and why';
    const named = value !== null && usedIn([path, value]);
    return named ? [{ path: `changes/${index}`, message }] : [];
  });
  if (errors.length > 0) {
    throw new ApiError('invalid', 'Nothing was sent, because saved recipes are public.', errors);
  }
}
