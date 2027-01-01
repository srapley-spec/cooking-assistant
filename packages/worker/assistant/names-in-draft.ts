/** Keeps a name that somebody typed into a draft from a model, which sees the whole of the draft. */
import {
  valueAt,
  type Draft,
  type DraftContent,
  type Ingredient,
  type Recipe,
} from '@cooking-assistant/core';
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

/** Where a flag points once the ids are plain. One whose line has gone points at the whole list. */
function plainPath(path: string, from: DraftContent, hide: Hide): string {
  const keys = path.split('/');
  const list = keys.indexOf('ingredients');
  const id = keys[list + 1];
  if (list < 0 || id === undefined || !saysWho(id, hide)) return path;
  const start = keys.slice(0, list + 1);
  const place = (/^(recipe|parts)$/.test(keys[0] ?? '') ? start : ['recipe', ...start]).join('/');
  const linesIn = (content: DraftContent) => (valueAt(content, place) ?? []) as Ingredient[];
  const at = linesIn(from).findIndex((one) => one.id === id);
  const plain = linesIn(withPlainIds(from, hide))[at]?.id;
  return (plain ? [...start, plain, ...keys.slice(list + 2)] : start).join('/');
}

export type Marked = Pick<Draft, 'recipe' | 'parts' | 'flags'>;

/** The same, with what is marked on it still pointing at the same lines. */
export const withPlainMarks = ({ flags, ...content }: Marked, hide: Hide): Marked => ({
  ...withPlainIds(content, hide),
  flags: flags.map(({ path, text }) => ({ path: plainPath(path, content, hide), text })),
});

/** What a model is shown of it. The draft itself keeps the names. */
export const withNamesHidden = <Shown>(shown: Shown, hide: Hide): Shown =>
  // Each text by itself: in JSON a new line is a letter, which would run into the name after it.
  JSON.parse(JSON.stringify(shown), (_, value: unknown) =>
    typeof value === 'string' ? hide(value) : value,
  ) as Shown;
