/** Saying whose picture is whose, all at once. It fills gaps, and never changes one already chosen. */
import { FACE_NAMES, newId, type Household } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { PEOPLE, SHARED } from '../api/shapes.ts';
import { isSame } from '../data/documents.ts';
import type { Env } from '../env.ts';
import { fillFaces } from '../store/faces.ts';
import { heartPeople } from '../store/heart-people.ts';
import { getHousehold, saveHousehold } from '../store/household.ts';
import { listProposals, settleProposals } from '../store/proposals.ts';
import type { FaceOf, FacesChange } from './types.ts';

const signsIn = (id: string) => id !== SHARED && PEOPLE.includes(id);
const listedAs = (household: Household | null, name: string) =>
  household?.people.find((one) => isSame(one.name, name));

/** Their sign-in, by its own name or by what they are called in the list of people. */
const signInOf = (household: Household | null, name: string): string | undefined =>
  [name.toLowerCase(), listedAs(household, name)?.id].find((id) => id !== undefined && signsIn(id));

/** Refuses a name that could be either of two people, and two names for one person. */
function requireDistinct(faces: FaceOf[], household: Household | null): void {
  for (const [index, { name }] of faces.entries()) {
    const id = signInOf(household, name);
    const isThem = (other: string) =>
      isSame(other, name) || (id !== undefined && signInOf(household, other) === id);
    if (faces.slice(0, index).some((other) => isThem(other.name))) {
      throw new ApiError('invalid', `${name} is named twice.`);
    }
    const listed = household?.people.filter((one) => isSame(one.name, name)) ?? [];
    if (listed.length > 1 && !signsIn(name.toLowerCase())) {
      throw new ApiError('invalid', `More than one person is called ${name}.`);
    }
  }
}

/** Those of them who have no picture yet. */
async function without(env: Env, faces: FaceOf[], household: Household | null) {
  requireDistinct(faces, household);
  const pictured = (await heartPeople(env)).filter(({ face }) => face !== undefined);
  return faces.filter(({ name }) => {
    const id = signInOf(household, name);
    return !pictured.some((one) => (id === undefined ? isSame(one.name, name) : one.id === id));
  });
}

export const inWords = (faces: FaceOf[]): string =>
  faces.map(({ name, face }) => `${name}: ${FACE_NAMES[face].toLowerCase()}`).join(', ');

const NOBODY: Household = { v: 1, people: [], groups: [], preferences: [], needs: [] };

/** A picture comes with a heart. Somebody not listed yet is added. */
function withFace(household: Household, { name, face }: FaceOf): Household {
  const { people, groups } = household;
  const listed = listedAs(household, name);
  const taken = [...PEOPLE, ...[...people, ...groups].map((one) => one.id)];
  const id = listed?.id ?? newId(name, taken);
  const pictured = { id, name: listed?.name ?? name, heart: { face } };
  return {
    ...household,
    people: listed ? people.map((one) => (one.id === id ? pictured : one)) : [...people, pictured],
  };
}

/** Fills in whoever has no picture yet, and changes nobody else. */
export async function giveFaces(env: Env, { faces }: Pick<FacesChange, 'faces'>): Promise<void> {
  const { household, revision } = await getHousehold(env);
  const wanted = await without(env, faces, household);
  const others = wanted.filter(({ name }) => signInOf(household, name) === undefined);
  if (others.length > 0) {
    await saveHousehold(env, others.reduce(withFace, household ?? NOBODY), revision);
  }
  const signingIn = wanted.flatMap(({ name, face }) => {
    const id = signInOf(household, name);
    return id === undefined ? [] : [[id, face] as const];
  });
  await fillFaces(env, signingIn);
}

/** What a person says now stands in place of anything suggested before, when these waited for a yes. */
async function dropSuggested(env: Env): Promise<void> {
  const waiting = await listProposals(env, {});
  const old = waiting.filter(({ change }) => change.kind === 'faces').map(({ id }) => id);
  await settleProposals(env, old, 'rejected');
}

/** What a person has said, done at once (D424). Answers who was given a picture. */
export async function giveFacesNow(env: Env, asked: FaceOf[]): Promise<FaceOf[]> {
  const faces = await without(env, asked, (await getHousehold(env)).household);
  if (faces.length === 0) throw new ApiError('conflict', 'Everyone named has a picture already.');
  await giveFaces(env, { faces });
  await dropSuggested(env);
  return faces;
}
