/** Suggesting how a person or a group likes their food, for a person to accept with one tap. */
import { newId, type Household, type RecipeMap } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { PEOPLE } from '../api/shapes.ts';
import { isSame } from '../data/documents.ts';
import { library } from '../data/library.ts';
import type { Env } from '../env.ts';
import {
  addPreference,
  getHousehold,
  isAboutTheSame,
  NOBODY_LISTED,
  saveHousehold,
  withPreference,
} from '../store/household.ts';
import { addProposals, listProposals, type StoredProposal } from '../store/proposals.ts';
import { describePreference } from './describe-people.ts';
import type { Origin, PreferenceChange } from './types.ts';

type NewGroup = NonNullable<PreferenceChange['newGroup']>;

export interface SaidTaste {
  /** As they are called. */
  who: string;
  isGroup: boolean;
  /** Who is in a group that is not listed yet, as they are called. */
  members?: string[] | undefined;
  kind: string;
  option: string;
}

// A phone types a curly apostrophe and most programs a straight one.
const plain = (name: string) => name.trim().replaceAll('’', "'");
const named = <T extends { name: string }>(all: T[], name: string): T[] =>
  all.filter((one) => isSame(plain(one.name), plain(name)));

const idForNew = ({ people, groups }: Household, name: string): string =>
  newId(name, [...PEOPLE, ...[...people, ...groups].map(({ id }) => id)]);

/** Another option would count nobody, because plans count people by a recipe's own options. */
function requireOffered({ kind, option }: SaidTaste, recipes: RecipeMap): void {
  const offered = Object.values(recipes)
    .flatMap(({ choices = [] }) => choices)
    .flatMap(({ kind: its, split, options }) =>
      split && its ? options.map(({ id }) => `${its}: ${id}`) : [],
    );
  if (offered.includes(`${kind}: ${option}`)) return;
  const known = [...new Set(offered)].join(', ') || 'nothing yet';
  throw new ApiError('invalid', `No recipe offers that. Recipes offer ${known}.`);
}

function onlyOne<T extends { name: string }>(all: T[], name: string): T | undefined {
  const [found, another] = named(all, name);
  if (another) throw new ApiError('invalid', `More than one is called ${name}.`);
  return found;
}

function personCalled({ people }: Household, name: string) {
  const found = onlyOne(people, name);
  if (!found) throw new ApiError('invalid', `${name} is not in the list of people.`);
  return found;
}

function changeFor(household: Household, said: SaidTaste): PreferenceChange {
  const { isGroup, members = [], kind, option } = said;
  const who = said.who.trim();
  const found = isGroup ? onlyOne(household.groups, who) : personCalled(household, who);
  const ids = members.map((name) => personCalled(household, name).id);
  return {
    kind: 'preference',
    preference: { who: found?.id ?? idForNew(household, who), kind, option },
    ...(!found && { newGroup: { name: who, members: [...new Set(ids)] } }),
  };
}

const isTheSame = (one: PreferenceChange, other: PreferenceChange) =>
  isAboutTheSame(one.preference, other.preference) &&
  one.preference.option === other.preference.option;

/** Who would be in it is part of what the person says yes to. */
function titleOf({ name, members }: NewGroup, people: Household['people']): string {
  const names = people.filter(({ id }) => members.includes(id)).map((one) => one.name);
  return names.length > 0 ? `${name} (a new group: ${names.join(', ')})` : `${name} (a new group)`;
}

export async function proposeTaste(
  env: Env,
  said: SaidTaste,
  origin: Origin,
): Promise<StoredProposal[]> {
  const { recipes } = await library(env);
  requireOffered(said, recipes);
  const household = (await getHousehold(env)).household ?? NOBODY_LISTED;
  const change = changeFor(household, said);
  const { preference, newGroup } = change;
  const stored = household.preferences.find((one) => isAboutTheSame(one, preference));
  if (stored?.option === preference.option) {
    throw new ApiError('conflict', 'That is in the app already.');
  }
  const waiting = await listProposals(env, {});
  if (waiting.some(({ change: one }) => one.kind === 'preference' && isTheSame(one, change))) {
    throw new ApiError('conflict', 'That is waiting for a yes in the app already.');
  }
  const { people, groups } = household;
  const added = newGroup
    ? [{ ...newGroup, id: preference.who, name: titleOf(newGroup, people) }]
    : [];
  const shown = describePreference(change, { people, groups: [...groups, ...added] }, recipes);
  return addProposals(env, [{ ...origin, change, was: null, shown }]);
}

/** The group may have been added since, by hand or with another of its tastes. */
function withGroup(household: Household, { name, members }: NewGroup) {
  // Somebody may have been taken off the list while this waited.
  const listedStill = members.filter((id) => household.people.some((one) => one.id === id));
  const [listed] = named(household.groups, name);
  if (!listed) {
    const added = { id: idForNew(household, name), name, members: listedStill };
    return { household: { ...household, groups: [...household.groups, added] }, who: added.id };
  }
  // Another suggestion for it may have been accepted that did not say who is in it.
  const groups = household.groups.map((one) =>
    one.id === listed.id && one.members.length === 0 ? { ...one, members: listedStill } : one,
  );
  return { household: { ...household, groups }, who: listed.id };
}

export async function acceptTaste(
  env: Env,
  { preference, newGroup }: PreferenceChange,
): Promise<void> {
  if (newGroup === undefined) {
    await addPreference(env, preference);
    return;
  }
  const { household: saved, revision } = await getHousehold(env);
  const { household, who } = withGroup(saved ?? NOBODY_LISTED, newGroup);
  await saveHousehold(env, withPreference(household, { ...preference, who }), revision);
}
