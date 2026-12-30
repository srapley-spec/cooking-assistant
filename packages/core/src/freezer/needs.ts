/** Whether something in the freezer suits whoever is eating, by the rules recipes are held to. */
import { allergenFor } from '../allergens/allergens.ts';
import { needsBrokenBy, type BrokenNeed, type Eating } from '../people/needs.ts';
import type { StoredFrozenThing } from './types.ts';

type Named = Pick<StoredFrozenThing, 'id' | 'name'>;

/** What a person has to look at on the packet before something frozen is used. */
export interface FrozenCheck {
  /** What somebody cannot have, or the diet it has to suit. An allergen always has one name. */
  term: string;
  /** Ready to show. It names the person, so it stays on the private screens. */
  message: string;
}

/** All that is known of something frozen is its name, so nothing here can say that it is safe. */
export const needsBrokenByFrozen = ({ id, name }: Named, eating: Eating): BrokenNeed[] =>
  needsBrokenBy(
    [
      {
        ...{ v: 1, id, name, source: { title: name }, serves: 1, steps: [] },
        ingredients: [{ id, item: name }],
      },
    ],
    eating,
  );

/** What has to be checked for these meals, or null when its name says that it will not do. */
export function checksFor(thing: Named, meals: readonly Eating[]): FrozenCheck[] | null {
  const broken = meals.flatMap((eating) => needsBrokenByFrozen(thing, eating));
  if (broken.some(({ kind }) => kind !== 'not-recorded')) return null;
  const checks = broken.map(({ term, message }) => ({
    term: allergenFor(term)?.name ?? term,
    message,
  }));
  return [...new Map(checks.map((check) => [check.message, check])).values()];
}
