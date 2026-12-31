/** What the people screen says about everyone, and what can be asked about their tastes. */
import { isNeedKnown, usuallyEats, type Household, type RecipeMap } from '@cooking-assistant/core';
import type { Option } from '../components/choices.tsx';
import type { OpenRow } from '../components/open-rows.tsx';
import type { Said } from '../components/said-list.tsx';
import { count, inWords, readable } from '../format/words.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { heartAs, isSameAbout, type About, type HeartAs } from './edit-household.ts';

/** Something people like different ways. */
export interface Taste {
  id: string;
  label: string;
  about: About;
  options: Option[];
}

/**
 * Only choices that can be shared out are asked about, because only those are counted person by
 * person. Recipes that make the same kind of choice are asked about once.
 */
export function tastesIn(recipes: RecipeMap): Taste[] {
  const tastes = new Map<string, Taste>();
  for (const { id: recipe, name, choices = [] } of Object.values(recipes)) {
    for (const { kind, label, options, split } of choices) {
      if (!split) continue;
      const id = kind ?? recipe;
      const known = tastes.get(id)?.options ?? [];
      const more = options.filter((option) => !known.some((one) => one.id === option.id));
      tastes.set(id, {
        id,
        label: kind === undefined ? `${name}: ${label.toLowerCase()}` : readable(kind),
        about: kind === undefined ? { recipe } : { kind },
        options: [...known, ...more.map((option) => ({ id: option.id, label: option.label }))],
      });
    }
  }
  return [...tastes.values()];
}

type Named = Household['people'][number];

export interface PeopleLists {
  people: OpenRow[];
  groups: OpenRow[];
}

function factsAbout({ needs, preferences }: Household, who: string): string[] {
  const own = needs.filter((need) => need.who === who).map(({ label }) => label);
  const likes = preferences.filter((one) => one.who === who).length;
  return [...own, ...(likes === 0 ? [] : [count(likes, 'preference')])];
}

export function toPeopleLists(household: Household): PeopleLists {
  const row = ({ id, name }: Named, facts: string[]): OpenRow => ({
    id,
    name,
    detail: facts.join(' · ') || 'Nothing recorded yet',
    href: withQuery(ROUTES.people, { id }),
  });
  return {
    people: household.people.map((one) => row(one, factsAbout(household, one.id))),
    groups: household.groups.map((one) =>
      row(one, [
        count(one.members.length + (one.others ?? 0), 'person', 'people'),
        ...factsAbout(household, one.id),
      ]),
    ),
  };
}

/** Something this person could be asked about, with what they said if they were. */
export interface AskedTaste extends Taste {
  liked: string;
}

export interface WhoView {
  id: string;
  name: string;
  needs: Said[];
  preferences: Said[];
  tastes: AskedTaste[];
  /** Null for a group, and for anyone who signs in: they always have one, and choose their own picture. */
  heart: HeartAs | null;
  /** Whether they count when nobody is picked. Null for whoever always does, and for a group. */
  eatsHere: boolean | null;
  /** Whoever signs in is always listed. */
  canRemove: boolean;
  /** Null for a person. */
  group: { members: string[]; others: number; from: Option[] } | null;
  /** The groups a person is in, in words. */
  memberOf: string | null;
}

type Likes = Household['preferences'];

function saidOf(likes: Likes, tastes: readonly Taste[], recipes: RecipeMap): Said[] {
  return likes.map((like) => {
    const { id, option, from, recipe, kind } = like;
    const taste = tastes.find(({ about }) => isSameAbout(about, like));
    const about = taste?.label ?? recipes[recipe ?? '']?.name ?? readable(kind ?? '');
    const liked = taste?.options.find((one) => one.id === option)?.label ?? readable(option);
    return { id, text: `${about}: ${liked}`, detail: from };
  });
}

const UNKNOWN_NEED = 'No recipe names this yet. Check the spelling, or it will never warn.';

/** What is asked only about a person who does not sign in. */
const asPerson = (guest: Named | undefined): Pick<WhoView, 'heart' | 'eatsHere'> => ({
  heart: guest ? heartAs(guest) : null,
  eatsHere: guest ? usuallyEats(guest) : null,
});

export function toWhoView(
  household: Household,
  id: string,
  recipes: RecipeMap,
  signIn: readonly string[] = [],
): WhoView | undefined {
  const { people, groups, needs } = household;
  const group = groups.find((one) => one.id === id);
  const person = people.find((one) => one.id === id);
  const who = group ?? person;
  if (!who) return undefined;
  const tastes = tastesIn(recipes);
  const likes = household.preferences.filter((one) => one.who === id);
  const isIn = groups.filter(({ members }) => members.includes(id)).map(({ name }) => name);
  const isGuest = person !== undefined && !signIn.includes(id);
  return {
    id,
    name: who.name,
    needs: needs
      .filter((need) => need.who === id)
      .map((need) => ({
        id: need.id,
        text: need.label,
        detail: isNeedKnown(need, recipes) ? undefined : UNKNOWN_NEED,
      })),
    preferences: saidOf(likes, tastes, recipes),
    tastes: tastes.map((taste) => ({
      ...taste,
      liked: likes.find((like) => isSameAbout(taste.about, like))?.option ?? '',
    })),
    ...asPerson(isGuest ? person : undefined),
    canRemove: isGuest || group !== undefined,
    group: group
      ? {
          members: group.members,
          others: group.others ?? 0,
          from: people.map((one) => ({ id: one.id, label: one.name })),
        }
      : null,
    memberOf: isIn.length === 0 ? null : `In ${inWords(isIn)}`,
  };
}
