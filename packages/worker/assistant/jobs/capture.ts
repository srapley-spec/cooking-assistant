/** Reads a recipe from a page, a photo or a description into a draft for a person to check. */
import {
  filedAs,
  filingNames,
  filingOf,
  onTheLists,
  type DraftContent,
  type DraftFlag,
  type FoodSafety,
  type Problem,
  type Recipe,
} from '@cooking-assistant/core';
import * as z from 'zod';
import { readPage, type Page } from '../../adapters/web-page.ts';
import { ApiError } from '../../api/api-error.ts';
import { recipeProblems, type NamedRecipe } from '../../data/documents.ts';
import { library, type Library } from '../../data/library.ts';
import { addDraft } from '../../store/drafts.ts';
import { askModel, type Judged } from '../ask.ts';
import type { Job } from '../job.ts';
import { RECIPE_FORMAT } from '../recipe-format.ts';

const recipeLike = z.looseObject({ id: z.string(), name: z.string() });
const answerShape = z.object({
  recipe: recipeLike,
  parts: z.array(recipeLike),
  flags: z.array(z.object({ path: z.string(), text: z.string() })),
});

/** Where the recipe is from is known here, so the model's word for it is not used. */
function withSource(recipe: unknown, link: string | undefined, page: Page | undefined): unknown {
  const { source, ...rest } = recipe as Partial<Recipe>;
  const described = Object.entries(source ?? {}).filter(([key]) => key !== 'url');
  const title = page?.title.slice(0, 200);
  return {
    ...rest,
    source: {
      ...Object.fromEntries(described),
      ...(title && { title }),
      ...(link && { url: link }),
      captured: new Date().toISOString().slice(0, 10),
    },
  };
}

const CHECK_TEMPERATURE = 'Check this temperature, and that it is safe for this food.';
const CHECK_WHOLE =
  'Check that this is one whole cut: not rolled, stuffed or minced. If it is, any temperature is allowed once it is seared all over. If it is not, it needs a safe minimum.';

/**
 * No limit for safe food is taken from a model: a person checks every one it wrote down, and that
 * a food without a limit is what the model says it is.
 */
function temperatureFlags(recipe: Recipe, at: string, table: FoodSafety | undefined): DraftFlag[] {
  return recipe.steps.flatMap(({ id, probes = [] }) =>
    probes.flatMap(({ food, safeMinimum }, index) => {
      const path = `${at}steps/${id}/probes/${index}`;
      const known = food === undefined ? undefined : table?.foods[food];
      if (known?.sear) return [{ path, text: CHECK_WHOLE }];
      return known && safeMinimum === undefined ? [] : [{ path, text: CHECK_TEMPERATURE }];
    }),
  );
}

const namesTaken = (sent: NamedRecipe[], { recipes }: Library): Problem[] =>
  sent
    .filter(({ recipe }) => Object.hasOwn(recipes, (recipe as Recipe).id))
    .map(({ at }) => ({ path: `${at}/id`, message: 'is the id of a recipe there is already' }));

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

/** A suggestion for the person to change. Only a person can add a name to the lists. */
const suggested = (recipe: Recipe, { categories }: Library): Recipe =>
  filedAs(recipe, onTheLists(categories, filingOf(recipe)));

type Read = DraftContent & { flags: DraftFlag[] };

export const capture: Job<{ link?: string | undefined }> = async (input) => {
  const { env, model, text, context, images = [] } = input;
  const { link } = context;
  if (!link && images.length === 0 && !text) {
    throw new ApiError('invalid', 'Give a link, a photo or a description.');
  }
  const books = await library(env);
  const foods = books.foodSafety?.foods ?? {};
  const page = link ? await readPage(link) : undefined;
  const draft = await askModel(env, model, {
    job: 'capture',
    text,
    images,
    facts: {
      page,
      recipeFormat: RECIPE_FORMAT,
      existingRecipes: Object.values(books.recipes).map(({ id, name }) => ({ id, name })),
      foods: Object.keys(foods),
      filing: filingNames(books.categories),
      foodsToSear: Object.keys(foods).filter((id) => foods[id]?.sear),
    },
    shape: answerShape,
    judge({ recipe, parts, flags }): Judged<Read> {
      const sourced = {
        recipe: withSource(recipe, link, page),
        parts: parts.map((part) => withSource(part, link, page)),
      };
      const sent = inDraft(sourced);
      const errors = [...namesTaken(sent, books), ...recipeProblems(sent, books)];
      if (errors.length > 0) return { ok: false, errors };
      const written = sourced as DraftContent;
      const read = {
        recipe: suggested(written.recipe, books),
        parts: written.parts.map((part) => suggested(part, books)),
      };
      const temperatures = [
        ...temperatureFlags(read.recipe, '', books.foodSafety),
        ...read.parts.flatMap((part, index) =>
          temperatureFlags(part, `parts/${index}/`, books.foodSafety),
        ),
      ];
      return { ok: true, value: { ...read, flags: [...flags, ...temperatures] } };
    },
  });
  const source = { link, text: text || undefined, images };
  return { draft: { id: await addDraft(env, { ...draft, source, isExample: model.isExample }) } };
};
