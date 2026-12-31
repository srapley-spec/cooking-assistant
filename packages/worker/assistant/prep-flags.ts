/** Prep that a new recipe asks for only in its list of ingredients, where a cook finds it too late. */
import type { DraftFlag, Recipe } from '@cooking-assistant/core';
import words from '../config/prep-words.json';

/** "finely chopped" in "onion, finely chopped". What comes first names the food: "chopped tomatoes". */
const askedFor = (item: string): string => item.split(',').slice(1).join(',').trim();

/** `cut ` ends in a space, so that it is not found in "cutlets". */
const stemsIn = (text: string): string[] =>
  words.stems.filter((stem) => `${text.toLowerCase()} `.includes(stem));

export function prepFlags({ ingredients, steps }: Recipe, at: string): DraftFlag[] {
  const doneTo = (id: string) =>
    steps
      .filter(({ kind, uses = [] }) => kind === 'action' && uses.includes(id))
      .map(({ text, detail = [] }) => [text, ...detail].join(' '))
      .join(' ');
  return ingredients.flatMap(({ id, item }, index) => {
    const asked = askedFor(item);
    const wanted = stemsIn(asked);
    if (wanted.length === 0 || stemsIn(doneTo(id)).length > 0) return [];
    return [{ path: `${at}ingredients/${index}`, text: `No step says when to do this: ${asked}.` }];
  });
}
