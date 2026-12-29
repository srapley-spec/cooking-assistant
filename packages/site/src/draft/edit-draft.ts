/** Changes a person makes to a draft before saving it. The draft that came is never altered. */
import { withValueAt, type DraftContent, type Recipe } from '@cooking-assistant/core';
import { parseNumber } from '../format/parse.ts';
import type { FieldKind } from './draft-fields.ts';

export interface Typed {
  kind: FieldKind;
  text: string;
}

/** What has been typed, by the path of the field. */
export type TypedFields = Readonly<Record<string, Typed>>;

const NOT_A_NUMBER = 'Use a number, such as 1.5';

/** `null` takes the value away, as in an adaptation. Undefined is a number that is not one. */
function valueOf({ kind, text }: Typed): unknown {
  const words = text.trim();
  if (words === '') return null;
  if (kind === 'number') return parseNumber(words) ?? undefined;
  if (kind === 'lines') return words.split('\n').filter((line) => line.trim() !== '');
  return words;
}

export interface Edited {
  content: DraftContent;
  /** By the path of the field. Nothing can be saved while there are any. */
  problems: Record<string, string>;
}

/** The draft with everything typed so far. A field that makes no sense keeps its old value. */
export function applyTyped(content: DraftContent, typed: TypedFields): Edited {
  const problems: Record<string, string> = {};
  let edited = content;
  for (const [path, entry] of Object.entries(typed)) {
    const value = valueOf(entry);
    if (value === undefined) problems[path] = NOT_A_NUMBER;
    else edited = withValueAt(edited, path, value) ?? edited;
  }
  return { content: edited, problems };
}

/** An id made from words, as the recipe format wants it: "Sea salt" is `sea-salt`. */
export function idFrom(words: string, taken: readonly string[]): string {
  const plain = words
    .normalize('NFKD')
    .toLowerCase()
    .replaceAll(/[^a-z0-9 -]/g, '')
    .trim()
    .replaceAll(/[ -]+/g, '-');
  const id = plain || 'ingredient';
  if (!taken.includes(id)) return id;
  const next = taken.findIndex((_, index) => !taken.includes(`${id}-${index + 2}`));
  return `${id}-${next + 2}`;
}

type Where = 'recipe' | `parts/${number}`;

const changeRecipe = (content: DraftContent, where: Where, to: (recipe: Recipe) => Recipe) => {
  if (where === 'recipe') return { ...content, recipe: to(content.recipe) };
  const at = Number(where.slice('parts/'.length));
  return { ...content, parts: content.parts.map((part, i) => (i === at ? to(part) : part)) };
};

export const addIngredient = (content: DraftContent, where: Where, item: string): DraftContent =>
  changeRecipe(content, where, (recipe) => {
    const id = idFrom(
      item,
      recipe.ingredients.map((one) => one.id),
    );
    return { ...recipe, ingredients: [...recipe.ingredients, { id, item: item.trim() }] };
  });

/** Steps stop using it too, because a step cannot use something that is not there. */
export const removeIngredient = (content: DraftContent, where: Where, id: string): DraftContent =>
  changeRecipe(content, where, (recipe) => ({
    ...recipe,
    ingredients: recipe.ingredients.filter((one) => one.id !== id),
    steps: recipe.steps.map((step) =>
      step.uses ? { ...step, uses: step.uses.filter((used) => used !== id) } : step,
    ),
  }));

/** What was typed about an ingredient goes with it, or it would lock Save or come back later. */
export const withoutIngredient = (typed: TypedFields, where: Where, id: string): TypedFields => {
  const under = `${where}/ingredients/${id}/`;
  return Object.fromEntries(Object.entries(typed).filter(([path]) => !path.startsWith(under)));
};

export type { Where };
