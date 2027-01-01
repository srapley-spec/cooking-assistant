/** New recipes in a model's answer: their shape, and checking them before anyone sees the draft. */
import {
  filedAs,
  filingNames,
  filingOf,
  omit,
  onTheLists,
  withWaysThatWork,
  type DraftContent,
  type DraftFlag,
  type FoodSafety,
  type Problem,
  type Recipe,
} from '@cooking-assistant/core';
import * as z from 'zod';
import { recipeProblems, type NamedRecipe } from '../data/documents.ts';
import type { Library } from '../data/library.ts';
import type { Judged } from './ask.ts';
import { RECIPE_FORMAT } from './recipe-format.ts';
import { prepFlags } from './prep-flags.ts';
import { temperatureFlags } from './temperatures.ts';

const recipeLike = z.looseObject({ id: z.string(), name: z.string() });
export const newRecipes = z.object({
  recipe: recipeLike,
  parts: z.array(recipeLike),
  flags: z.array(z.object({ path: z.string(), text: z.string() })),
});

export type ReadRecipes = DraftContent & { flags: DraftFlag[] };

export const inDraft = ({
  recipe,
  parts,
}: {
  recipe: unknown;
  parts: unknown[];
}): NamedRecipe[] => [
  { at: 'recipe', recipe },
  ...parts.map((part, index) => ({ at: `parts/${index}`, recipe: part })),
];

/** Each recipe in a draft, with the start of a flag's path to it. */
export const withPaths = ({ recipe, parts }: DraftContent) => [
  { at: '', recipe },
  ...parts.map((part, index) => ({ at: `parts/${index}/`, recipe: part })),
];

const namesTaken = (sent: NamedRecipe[], { recipes }: Library): Problem[] =>
  sent
    .filter(({ recipe }) => Object.hasOwn(recipes, (recipe as Recipe).id))
    .map(({ at }) => ({ path: `${at}/id`, message: 'is the id of a recipe there is already' }));

export const recipeNames = ({ recipes }: Library) =>
  Object.values(recipes).map(({ id, name }) => ({ id, name }));

/** What a model has to know to write a recipe that fits beside the ones there are. */
export const formatFacts = (books: Library) => ({
  recipeFormat: RECIPE_FORMAT,
  existingRecipes: recipeNames(books),
  filing: filingNames(books.categories),
});

/** A suggestion for the person to change. Only a person can add a name to the lists. */
const suggested = (recipe: Recipe, { categories }: Library): Recipe =>
  withWaysThatWork(filedAs(recipe, onTheLists(categories, filingOf(recipe))));

/** How to make it without an allergen is the assistant's own idea, whatever the source says. */
const waysToCheck = (content: DraftContent): DraftFlag[] =>
  withPaths(content).flatMap(({ at, recipe }) =>
    (recipe.canBeMadeFree ?? []).map((_, index) => ({
      path: `${at}canBeMadeFree/${index}`,
      text: 'The assistant suggested this. Check that it covers everything and would work.',
    })),
  );

/** What the app can see for itself that a person should check in recipes an assistant wrote. */
export function checksOn(content: DraftContent, table: FoodSafety | undefined): DraftFlag[] {
  const written = withPaths(content);
  return [
    ...written.flatMap(({ at, recipe }) => temperatureFlags(recipe, at, table)),
    ...written.flatMap(({ at, recipe }) => prepFlags(recipe, at)),
    ...waysToCheck(content),
  ];
}

type Said = Omit<Partial<Recipe>, 'untested'>;

/**
 * `finish` adds what the app knows and the model may not say: where a recipe is from, and whether
 * anybody has cooked it.
 */
export function judgeNewRecipes(
  { recipe, parts, flags }: z.infer<typeof newRecipes>,
  books: Library,
  finish: (said: Said) => object,
): Judged<ReadRecipes> {
  const finished = (one: Partial<Recipe>) => finish(omit(one, ['untested']));
  const content = {
    recipe: finished(recipe),
    parts: parts.map((part) => finished(part)),
  };
  const sent = inDraft(content);
  const errors = [...namesTaken(sent, books), ...recipeProblems(sent, books)];
  if (errors.length > 0) return { ok: false, errors };
  const written = content as DraftContent;
  const read = {
    recipe: suggested(written.recipe, books),
    parts: written.parts.map((part) => suggested(part, books)),
  };
  return { ok: true, value: { ...read, flags: [...flags, ...checksOn(read, books.foodSafety)] } };
}

export const today = () => new Date().toISOString().slice(0, 10);
