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

export interface SaidTaste {
  /** As they are called. */
  who: string;
  isGroup: boolean;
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

function changeFor(household: Household, said: SaidTaste): PreferenceChange {
  const { isGroup, kind, option } = said;
  const who = said.who.trim();
  const [found, another] = named(isGroup ? household.groups : household.people, who);
  if (another) throw new ApiError('invalid', `More than one is called ${who}.`);
  if (!found && !isGroup) throw new ApiError('invalid', `${who} is not in the list of people.`);
  return {
    kind: 'preference',
    preference: { who: found?.id ?? idForNew(household, who), kind, option },
    ...(!found && { newGroup: who }),
  };
}

const isTheSame = (one: PreferenceChange, other: PreferenceChange) =>
  isAboutTheSame(one.preference, other.preference) &&
  one.preference.option === other.preference.option;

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
  const added = newGroup === undefined ? [] : [{ id: preference.who, name: newGroup, members: [] }];
  const shown = describePreference(change, { people, groups: [...groups, ...added] }, recipes);
  return addProposals(env, [{ ...origin, change, was: null, shown }]);
}

/** The group may have been added since, by hand or with another of its tastes. */
function withGroup(household: Household, name: string): { household: Household; who: string } {
  const [listed] = named(household.groups, name);
  if (listed) return { household, who: listed.id };
  const who = idForNew(household, name);
  const groups = [...household.groups, { id: who, name, members: [] }];
  return { household: { ...household, groups }, who };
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
