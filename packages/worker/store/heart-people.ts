/** Who has a heart to give. Their names and pictures are private, and come only from the store. */
import type { HeartPerson } from '@cooking-assistant/core';
import { PEOPLE, SHARED } from '../api/shapes.ts';
import type { Env } from '../env.ts';
import { allFaces } from './faces.ts';
import { getHousehold } from './household.ts';

const inCapitals = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1);

/** Everyone who signs in, then the people of the household who were given a heart. */
export async function heartPeople(env: Env): Promise<HeartPerson[]> {
  const [{ household }, faces] = await Promise.all([getHousehold(env), allFaces(env)]);
  const signingIn = PEOPLE.filter((id) => id !== SHARED).map((id): HeartPerson => {
    const face = faces.get(id);
    return { id, name: inCapitals(id), ...(face && { face }) };
  });
  const others = (household?.people ?? []).flatMap(({ id, name, heart }): HeartPerson[] =>
    heart && !PEOPLE.includes(id) ? [{ id, name, ...heart }] : [],
  );
  return [...signingIn, ...others];
}
