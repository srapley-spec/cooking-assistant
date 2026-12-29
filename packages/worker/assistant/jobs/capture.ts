/** Reads a recipe from a page, a photo or a description into a draft for a person to check. */
import {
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

/** No limit for safe food is taken from a model: a person checks every one it wrote down. */
function temperatureFlags(recipe: Recipe, at: string, table: FoodSafety | undefined): DraftFlag[] {
  return recipe.steps.flatMap(({ id, probes = [] }) =>
    probes.flatMap(({ food, safeMinimum }, index) =>
      safeMinimum === undefined && food !== undefined && table?.foods[food]
        ? []
        : [
            {
              path: `${at}steps/${id}/probes/${index}`,
              text: 'Check this temperature, and that it is safe for this food.',
            },
          ],
    ),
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

type Read = DraftContent & { flags: DraftFlag[] };

export const capture: Job<{ link?: string | undefined }> = async (input) => {
  const { env, model, text, context, image } = input;
  const { link } = context;
  if (!link && !image && !text) {
    throw new ApiError('invalid', 'Give a link, a photo or a description.');
  }
  const books = await library(env);
  const page = link ? await readPage(link) : undefined;
  const draft = await askModel(env, model, {
    job: 'capture',
    text,
    image,
    facts: {
      page,
      existingRecipes: Object.values(books.recipes).map(({ id, name }) => ({ id, name })),
      foods: Object.keys(books.foodSafety?.foods ?? {}),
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
      const read = sourced as DraftContent;
      const temperatures = [
        ...temperatureFlags(read.recipe, '', books.foodSafety),
        ...read.parts.flatMap((part, index) =>
          temperatureFlags(part, `parts/${index}/`, books.foodSafety),
        ),
      ];
      return { ok: true, value: { ...read, flags: [...flags, ...temperatures] } };
    },
  });
  const source = { link, text: text || undefined, image };
  return { draft: { id: await addDraft(env, { ...draft, source, isExample: model.isExample }) } };
};
