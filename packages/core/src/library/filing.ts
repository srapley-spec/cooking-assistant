/** The two lists recipes and menus are filed under, and what happens to a name that is new to them. */
import { omit } from '../lookup.ts';
import type { Categories, Menu, Recipe } from '../types.ts';
import { plain } from './text.ts';

export const FILING_LISTS = ['typeOfMeal', 'timeOfYear'] as const;
export type FilingList = (typeof FILING_LISTS)[number];
/** Where one recipe is filed. Several names on each list are allowed. */
export type Filing = Record<FilingList, string[]>;

type Filed = Pick<Recipe | Menu, FilingList>;

const eachList = (namesFor: (list: FilingList) => string[]): Filing => ({
  typeOfMeal: namesFor('typeOfMeal'),
  timeOfYear: namesFor('timeOfYear'),
});

export const filingOf = (item: Filed): Filing => eachList((list) => item[list] ?? []);

/** The names on each list, in the order they are kept. */
export const filingNames = ({ typeOfMeal, timeOfYear }: Categories): Filing => ({
  typeOfMeal,
  timeOfYear: timeOfYear.map(({ name }) => name),
});

/** A name as it is already written, if it is there: "sunday lunch" is "Sunday lunch". */
export function asWritten(names: readonly string[], typed: string): string {
  const name = typed.trim();
  return names.find((known) => plain(known) === plain(name)) ?? name;
}

/** Until a person has added to the lists, they hold whatever the recipes and menus use. */
export function listsInUse(items: readonly Filed[]): Categories {
  const used = eachList((list) => [...new Set(items.flatMap((item) => item[list] ?? []))]);
  return { v: 1, ...used, timeOfYear: used.timeOfYear.map((name) => ({ name })) };
}

/** Files something, writing each name as the lists have it. A name they lack is added to them. */
export function fileUnder(
  categories: Categories,
  filing: Filing,
): { filing: Filing; categories: Categories } {
  const names = filingNames(categories);
  const wanted = eachList((list) => {
    const known = [...names[list]];
    const written = filing[list].map((typed) => {
      const name = asWritten(known, typed);
      if (!known.includes(name)) known.push(name);
      return name;
    });
    return [...new Set(written)].filter(Boolean);
  });
  const added = eachList((list) => wanted[list].filter((name) => !names[list].includes(name)));
  if (FILING_LISTS.every((list) => added[list].length === 0)) {
    return { filing: wanted, categories };
  }
  return {
    filing: wanted,
    categories: {
      ...categories,
      typeOfMeal: [...categories.typeOfMeal, ...added.typeOfMeal],
      timeOfYear: [...categories.timeOfYear, ...added.timeOfYear.map((name) => ({ name }))],
    },
  };
}

/** Only what is on the lists already, for a suggestion nobody has agreed to yet. */
export function onTheLists(categories: Categories, filing: Filing): Filing {
  const names = filingNames(categories);
  return eachList((list) => [
    ...new Set(
      filing[list]
        .map((name) => asWritten(names[list], name))
        .filter((name) => names[list].includes(name)),
    ),
  ]);
}

/** The same document filed elsewhere. A list with nothing on it is left out of the document. */
export function filedAs<T extends Filed>(item: T, filing: Filing): T {
  const kept = Object.entries(filing).filter(([, names]) => names.length > 0);
  return { ...omit(item, FILING_LISTS), ...Object.fromEntries(kept) } as T;
}
