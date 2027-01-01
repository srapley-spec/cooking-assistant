/** What the screen for checking a draft shows, worked out from the draft and what is wrong with it. */
import {
  ALLERGENS,
  sayWay,
  valueAt,
  type Draft,
  type DraftContent,
  type JpegImage,
  type Problem,
  type Recipe,
} from '@cooking-assistant/core';
import type { Flag } from '../components/status-flag.tsx';
import { certaintyFlag } from '../format/certainty.ts';
import { formatIngredient } from '../format/quantity.ts';
import { readable } from '../format/words.ts';
import { stepFacts, webAddress } from '../recipe/recipe-view-model.ts';
import { servesFacts } from '../recipe/serves-facts.ts';
import {
  ingredientFields,
  recipeFields,
  stepFields,
  wayFields,
  type DraftField,
} from './draft-fields.ts';
import type { Where } from './edit-draft.ts';

export interface DraftLine {
  /** Where it is in the draft, such as `recipe/ingredients/salt`. */
  path: string;
  id: string;
  text: string;
  detail: string[];
  facts: string[];
  flag: Flag | undefined;
  /** What to check here, from whoever made the draft, or what stops it being saved. */
  notes: string[];
  fields: DraftField[];
}

export interface DraftRecipe {
  where: Where;
  about: DraftLine;
  ingredients: DraftLine[];
  steps: DraftLine[];
  /** How it can be made without an allergen it has. */
  ways: DraftLine[];
}

/** A line that somebody should look at before saving, and why. */
export interface Marked {
  path: string;
  text: string;
  why: string[];
}

export interface DraftView {
  /** Every line that is marked, in the order of the card. */
  marked: Marked[];
  recipes: DraftRecipe[];
  /** Notes about nothing in particular. */
  general: string[];
  /** One sentence saying how much there is to check, so a recipe with nothing marked is quick. */
  toCheck: string;
}

type Line = Omit<DraftLine, 'notes'>;

const linesOf = ({ about, ingredients, steps, ways }: DraftRecipe): DraftLine[] => [
  about,
  ...ingredients,
  ...steps,
  ...ways,
];

const linesWithNotes = (recipe: DraftRecipe): string[] =>
  linesOf(recipe)
    .filter(({ notes }) => notes.length > 0)
    .map(({ path }) => path);

const NOTHING_MARKED = 'Nothing is marked. Read it through, then save it.';

const sayToCheck = (marked: number): string => {
  if (marked === 0) return NOTHING_MARKED;
  return `${marked === 1 ? '1 thing' : `${marked} things`} to check, marked below.`;
};

const toAbout = (recipe: Recipe, where: Where): Line => ({
  path: where,
  id: recipe.id,
  text: recipe.name,
  detail: recipe.summary ? [recipe.summary] : [],
  facts: servesFacts(recipe),
  flag: undefined,
  fields: recipeFields(recipe, where),
});

const toIngredients = (recipe: Recipe, where: Where): Line[] =>
  recipe.ingredients.map((ingredient) => {
    const path = `${where}/ingredients/${ingredient.id}`;
    return {
      path,
      id: ingredient.id,
      text: formatIngredient(ingredient),
      detail: ingredient.note ? [ingredient.note] : [],
      facts: [],
      flag: certaintyFlag(ingredient.status),
      fields: ingredientFields(ingredient, path),
    };
  });

const toSteps = (recipe: Recipe, where: Where): Line[] =>
  recipe.steps.map((step) => {
    const path = `${where}/steps/${step.id}`;
    return {
      path,
      id: step.id,
      text: step.text,
      detail: step.detail ?? [],
      facts: stepFacts(recipe, step),
      flag: certaintyFlag(step.status),
      fields: stepFields(step, path),
    };
  });

const toWays = (recipe: Recipe, where: Where): Line[] =>
  (recipe.canBeMadeFree ?? []).map((way, index) => {
    const path = `${where}/canBeMadeFree/${index}`;
    const swaps = way.swaps.map(({ ingredient, use }) => ({
      item: recipe.ingredients.find(({ id }) => id === ingredient)?.item ?? ingredient,
      use,
    }));
    return {
      path,
      id: way.allergen,
      text: `To make it ${ALLERGENS.find(({ id }) => id === way.allergen)?.free ?? way.allergen}`,
      detail: sayWay({ swaps, notes: way.notes ?? [] }),
      facts: [],
      flag: undefined,
      fields: wayFields(recipe, way, path),
    };
  });

/** A flag's path starts inside the recipe; a problem's starts at the draft. */
const fromDraft = (path: string): string =>
  /^(recipe|parts)(\/|$)/.test(path) ? path : `recipe/${path}`;

/** Whether a path leads to this line or inside it. Paths may use ids or positions. */
function leadsTo(content: DraftContent, path: string, line: Line): boolean {
  const subject = valueAt(content, line.path);
  const keys = path.split('/');
  return keys.some((_, index) => valueAt(content, keys.slice(0, index + 1).join('/')) === subject);
}

export function toDraftView(
  content: DraftContent,
  flags: Draft['flags'],
  problems: Problem[],
): DraftView {
  const notes = [
    ...problems.map(({ path, message }) => ({ path, text: readable(message) })),
    ...flags,
  ].map(({ path, text }) => ({ path: fromDraft(path), text }));
  const placed = new Set<(typeof notes)[number]>();

  /** Lines inside a recipe are offered their notes first; what is left belongs to the recipe. */
  const withNotes = (line: Line): DraftLine => {
    const own = notes.filter((note) => !placed.has(note) && leadsTo(content, note.path, line));
    own.forEach((note) => placed.add(note));
    return { ...line, notes: own.map(({ text }) => text) };
  };

  const toRecipe = (recipe: Recipe, where: Where): DraftRecipe => {
    const ingredients = toIngredients(recipe, where).map(withNotes);
    const steps = toSteps(recipe, where).map(withNotes);
    const ways = toWays(recipe, where).map(withNotes);
    return { where, ingredients, steps, ways, about: withNotes(toAbout(recipe, where)) };
  };

  const recipes = [
    toRecipe(content.recipe, 'recipe'),
    ...content.parts.map((part, index) => toRecipe(part, `parts/${index}`)),
  ];
  /** A line that only carries its own flag, such as "Not recorded", is marked too. */
  const marked = recipes.flatMap(linesOf).flatMap(({ path, text, notes, flag }): Marked[] => {
    if (notes.length > 0) return [{ path, text, why: notes }];
    return flag ? [{ path, text, why: [flag.text] }] : [];
  });
  const flaggedOnly = marked.length - new Set(recipes.flatMap(linesWithNotes)).size;
  return {
    marked,
    recipes,
    general: notes.filter((note) => !placed.has(note)).map(({ text }) => text),
    toCheck: sayToCheck(notes.length + flaggedOnly),
  };
}

export interface DraftSource {
  title: string;
  /** What saving it says the person has done. */
  save: string;
  /** Nobody can have cooked one that was only just made up. */
  maybeCooked: boolean;
  link: string | undefined;
  text: string | undefined;
  /** What the person asked to have worked in when they added it. */
  asked: string | undefined;
  /** Every photo it was read from, in reading order. */
  images: JpegImage[];
  /** Said plainly, so a made-up recipe is never mistaken for a real one. */
  notes: string[];
}

const MADE_UP =
  'Claude made this recipe up, and nobody has cooked it. Read it through before you save it.';
const MISREAD = 'The assistant can misread a quantity. Nothing is saved until you save it.';
const EXAMPLE = 'This is an example, because no assistant is connected to the app yet.';

export const toDraftSource = ({ source, example, recipe }: Draft): DraftSource => ({
  title: recipe.untested ? 'You asked for' : 'Check it against',
  save: `I’ve ${recipe.untested ? 'read' : 'checked'} it: save the recipe`,
  maybeCooked: !recipe.untested,
  link: webAddress(source?.link),
  text: source?.text,
  asked: source?.notes,
  images: source?.images ?? [],
  notes: [...(example ? [EXAMPLE] : []), recipe.untested ? MADE_UP : MISREAD],
});
