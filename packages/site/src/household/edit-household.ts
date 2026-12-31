/** Every change that can be made to the people, their groups, their tastes and their needs. */
import {
  newId,
  omit,
  type Face,
  type Household,
  type Need,
  type Preference,
} from '@cooking-assistant/core';

const idsIn = ({ people, groups }: Household): string[] =>
  [...people, ...groups].map(({ id }) => id);

/** What a new person or group will be called by the app, so that it can be opened once saved. */
export const idFor = (household: Household, name: string): string => newId(name, idsIn(household));

export const addPerson = (household: Household, name: string): Household => ({
  ...household,
  people: [...household.people, { id: idFor(household, name), name }],
});

export const addGroup = (household: Household, name: string): Household => ({
  ...household,
  groups: [...household.groups, { id: idFor(household, name), name, members: [] }],
});

const named =
  (id: string, name: string) =>
  <T extends { id: string; name: string }>(one: T): T =>
    one.id === id ? { ...one, name } : one;

export const rename = (household: Household, id: string, name: string): Household => ({
  ...household,
  people: household.people.map(named(id, name)),
  groups: household.groups.map(named(id, name)),
});

/** Takes a person or group away, with everything said about them. */
export function removeWho(household: Household, id: string): Household {
  const isOther = (one: { id: string }) => one.id !== id;
  const isAboutOther = ({ who }: { who: string }) => who !== id;
  return {
    ...household,
    people: household.people.filter(isOther),
    groups: household.groups
      .filter(isOther)
      .map((group) => ({ ...group, members: group.members.filter((member) => member !== id) })),
    preferences: household.preferences.filter(isAboutOther),
    needs: household.needs.filter(isAboutOther),
  };
}

/** Whether somebody has a heart of their own, and what stands for them on it. */
export type HeartAs = 'none' | 'initial' | Face;

export const heartAs = ({ heart }: Household['people'][number]): HeartAs =>
  heart ? (heart.face ?? 'initial') : 'none';

const withHeart = (
  person: Household['people'][number],
  as: HeartAs,
): Household['people'][number] => {
  if (as === 'none') return omit(person, ['heart']);
  return { ...person, heart: as === 'initial' ? {} : { face: as } };
};

export const giveHeart = (household: Household, id: string, as: HeartAs): Household => ({
  ...household,
  people: household.people.map((one) => (one.id === id ? withHeart(one, as) : one)),
});

/** Whether they count when nobody is picked. */
export const setEatsHere = (household: Household, id: string, eatsHere: boolean): Household => ({
  ...household,
  people: household.people.map((one) => (one.id === id ? { ...one, eatsHere } : one)),
});

type Group = Household['groups'][number];

const changeGroup = (household: Household, id: string, to: (group: Group) => Group): Household => ({
  ...household,
  groups: household.groups.map((group) => (group.id === id ? to(group) : group)),
});

export const setMember = (household: Household, group: string, person: string, on: boolean) =>
  changeGroup(household, group, (one) => {
    const members = one.members.filter((member) => member !== person);
    return { ...one, members: on ? [...members, person] : members };
  });

/** People in the group who are not listed by name. */
export const setOthers = (household: Household, group: string, others: number) =>
  changeGroup(household, group, (one) => ({ ...one, others }));

/** What a need can be about: something to keep out, or something the food has to be. */
export type NeedIs = 'avoid' | 'diet';

const BETWEEN = /[,;/&+()[\]\n]|\b(?:and|or)\b/i;
const LEADING_NO = /^(?:no|not|any|without)\s+/i;

/**
 * Each thing in what was typed. Recipes are checked for one thing at a time, so "nuts and celery"
 * kept whole would match neither.
 */
export function termsIn(text: string, is: NeedIs): string[] {
  const terms = text
    .split(BETWEEN)
    .map((term) => term.trim().replace(/[.!]+$/, ''))
    .map((term) => (is === 'avoid' ? term.replace(LEADING_NO, '') : term));
  return [...new Set(terms)].filter((term) => /\p{L}/u.test(term));
}

const hasNeed = ({ needs }: Household, who: string, is: NeedIs, term: string): boolean =>
  needs.some(
    (need) => need.who === who && need[is]?.some((one) => one.toLowerCase() === term.toLowerCase()),
  );

function addTerm(household: Household, who: string, is: NeedIs, term: string): Household {
  if (hasNeed(household, who, is, term)) return household;
  const label = is === 'avoid' ? `No ${term}` : term;
  const need: Need = {
    ...(is === 'avoid' ? { avoid: [term] } : { diet: [term] }),
    id: newId(
      `${who} ${label}`,
      household.needs.map(({ id }) => id),
    ),
    who,
    label,
  };
  return { ...household, needs: [...household.needs, need] };
}

/** One need for each thing typed, so that what is checked is what is on the screen. */
export const addNeeds = (household: Household, who: string, is: NeedIs, text: string): Household =>
  termsIn(text, is).reduce((all, term) => addTerm(all, who, is, term), household);

export const removeNeed = (household: Household, id: string): Household => ({
  ...household,
  needs: household.needs.filter((need) => need.id !== id),
});

/** What a preference is about: every choice of one kind, or one recipe. */
export type About = { kind: string } | { recipe: string };

type MaybeAbout = Pick<Preference, 'kind' | 'recipe'>;

export const isSameAbout = (one: MaybeAbout, other: MaybeAbout): boolean =>
  one.kind === other.kind && one.recipe === other.recipe;

/** Someone likes one thing or another, so a new answer takes the place of the old. */
export function setPreference(
  household: Household,
  who: string,
  about: About,
  option: string,
): Household {
  const others = household.preferences.filter((one) => one.who !== who || !isSameAbout(one, about));
  const id = newId(
    `${who} ${Object.values(about).join(' ')}`,
    others.map((one) => one.id),
  );
  return { ...household, preferences: [...others, { id, who, ...about, option }] };
}

export const removePreference = (household: Household, id: string): Household => ({
  ...household,
  preferences: household.preferences.filter((one) => one.id !== id),
});
