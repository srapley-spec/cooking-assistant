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
