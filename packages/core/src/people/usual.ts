/** Who is taken to be eating when nobody has been picked, and whose needs that leaves out. */
import type { Coming, Household } from '../types.ts';
import { eatersOf, isAbout } from './eaters.ts';

type Person = Household['people'][number];

/**
 * Unless it says otherwise, somebody with a heart of their own lives here: hearts are given to the
 * household. Anyone else counts once they are picked. The server says so of whoever signs in.
 */
export const usuallyEats = ({ heart, eatsHere }: Person): boolean =>
  eatsHere ?? heart !== undefined;

export const usualTable = ({ people }: Household): Coming => ({
  ids: people.filter(usuallyEats).map(({ id }) => id),
  others: 0,
});

/**
 * Whoever was picked. With nobody picked, whoever usually eats here and no visitor, even when it was
 * said how many are coming: that number still stands, unless more than that usually eat here.
 */
export function whoCounts(household: Household, picked: Coming | null | undefined): Coming {
  if (picked && picked.ids.length > 0) return picked;
  const { ids } = usualTable(household);
  return { ids, others: Math.max(0, (picked?.others ?? 0) - ids.length) };
}

/** Whoever has a need that does not count at this table, and how each need is written. */
export function notCounted(
  household: Household,
  coming: Coming,
): { name: string; needs: string[] }[] {
  const eaters = eatersOf(coming, household);
  return [...household.people, ...household.groups].flatMap(({ id, name }) => {
    if (eaters.some((eater) => isAbout(id, eater))) return [];
    const needs = household.needs.filter(({ who }) => who === id).map(({ label }) => label);
    return needs.length > 0 ? [{ name, needs }] : [];
  });
}
