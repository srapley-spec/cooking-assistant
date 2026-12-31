import {
  validateHousehold,
  type Household,
  type Preference,
  type SavedHousehold,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { refuseProblems } from '../api/refuse.ts';
import { PEOPLE, SHARED } from '../api/shapes.ts';
import type { Env } from '../env.ts';
import { keepHeartsOf } from './hearts.ts';
import { getDocument, saveDocument } from './private-documents.ts';

const inCapitals = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1);

/** Whoever signs in eats here too, so they are always listed, with nobody having to add them. */
function withWhoSignsIn(household: Household): Household {
  const { people, groups } = household;
  const signsIn = PEOPLE.filter((id) => id !== SHARED);
  const taken = [...people, ...groups].map(({ id }) => id);
  return {
    ...household,
    people: [
      ...signsIn
        .filter((id) => !taken.includes(id))
        .map((id) => ({ id, name: inCapitals(id), eatsHere: true })),
      ...people.map((one) => (signsIn.includes(one.id) ? { ...one, eatsHere: true } : one)),
    ],
  };
}

/** Before anybody has been added. */
export const NOBODY_LISTED = withWhoSignsIn({
  ...{ v: 1, people: [], groups: [], preferences: [], needs: [] },
});

export async function getHousehold(env: Env): Promise<SavedHousehold> {
  const { revision, body } = await getDocument<Household>(env, 'household');
  return { revision, household: body && withWhoSignsIn(body) };
}

export async function saveHousehold(
  env: Env,
  household: unknown,
  revision: number,
): Promise<SavedHousehold> {
  refuseProblems('The list of people is not right yet.', validateHousehold(household).errors);
  const body = household as Household;
  const saved = await saveDocument(env, 'household', { revision, body });
  await keepHeartsOf(env, [...PEOPLE, ...body.people.map(({ id }) => id)]);
  return { revision: saved, household: withWhoSignsIn(body) };
}

type Unsaved<T> = T extends unknown ? Omit<T, 'id'> : never;
export type NewPreference = Unsaved<Preference>;

export const isAboutTheSame = (one: NewPreference, other: NewPreference) =>
  one.who === other.who && one.kind === other.kind && one.recipe === other.recipe;

/** With what a person has confirmed. It replaces what was said before about the same thing. */
export function withPreference(household: Household, added: NewPreference): Household {
  const kept = household.preferences.filter((preference) => !isAboutTheSame(preference, added));
  const preferences = [...kept, { ...added, id: `preference-${crypto.randomUUID()}` }];
  return { ...household, preferences };
}

export async function addPreference(env: Env, added: NewPreference): Promise<SavedHousehold> {
  const { revision, household } = await getHousehold(env);
  if (!household) throw new ApiError('conflict', 'Add the people first.');
  return saveHousehold(env, withPreference(household, added), revision);
}
