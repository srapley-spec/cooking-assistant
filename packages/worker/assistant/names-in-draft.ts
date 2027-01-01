/** Keeps a name that somebody typed into a draft from a model, which sees the whole of the draft. */
import type { DraftContent, Recipe } from '@cooking-assistant/core';
import type { Pseudonyms } from './pseudonyms.ts';

type Hide = Pseudonyms['hide'];

/** A line's id is made from what was typed on it: "Robin has no flour" gives `robin-has-no-flour`. */
const saysWho = (id: string, hide: Hide): boolean => {
  const words = id.replaceAll('-', ' ');
  return hide(words) !== words;
};

function plainIds(recipe: Recipe, hide: Hide): Recipe {
  const ids = new Set(recipe.ingredients.map(({ id }) => id));
  const used = new Set(recipe.steps.flatMap(({ uses = [] }) => uses));
  const free = () => {
    let count = 1;
    while (ids.has(`added-${count}`)) count += 1;
    ids.add(`added-${count}`);
    return `added-${count}`;
  };
  const ingredients = recipe.ingredients.map((one) =>
    saysWho(one.id, hide) && !used.has(one.id) ? { ...one, id: free() } : one,
  );
  return { ...recipe, ingredients };
}

/** The same draft, with an id that says who somebody is replaced by one that does not. */
export const withPlainIds = ({ recipe, parts }: DraftContent, hide: Hide): DraftContent => ({
  recipe: plainIds(recipe, hide),
  parts: parts.map((part) => plainIds(part, hide)),
});

/** What a model is shown of it. The draft itself keeps the names. */
export const withNamesHidden = (recipes: Recipe[], hide: Hide): Recipe[] =>
  // Each text by itself: in JSON a new line is a letter, which would run into the name after it.
  JSON.parse(JSON.stringify(recipes), (_, value: unknown) =>
    typeof value === 'string' ? hide(value) : value,
  ) as Recipe[];
