/** Reads a recipe from a page, a photo or a description into a draft for a person to check. */
import type { Recipe } from '@cooking-assistant/core';
import { readPage, type Page } from '../../adapters/web-page.ts';
import { ApiError } from '../../api/api-error.ts';
import { library } from '../../data/library.ts';
import { getHousehold } from '../../store/household.ts';
import type { Env } from '../../env.ts';
import { addDraft } from '../../store/drafts.ts';
import { askModel } from '../ask.ts';
import type { Job } from '../job.ts';
import { namesSomebody } from '../names-somebody.ts';
import {
  formatFacts,
  judgeNewRecipes,
  newRecipes,
  today,
  type ReadRecipes,
} from '../new-recipes.ts';

/** Where the recipe is from is known here, so the model's word for it is not used. */
function withSource(
  { source, ...rest }: Partial<Recipe>,
  link: string | undefined,
  page: Page | undefined,
): object {
  const described = Object.entries(source ?? {}).filter(([key]) => key !== 'url');
  const title = page?.title.slice(0, 200);
  return {
    ...rest,
    source: {
      ...Object.fromEntries(described),
      ...(title && { title }),
      ...(link && { url: link }),
      captured: today(),
    },
  };
}

interface Context {
  link?: string | undefined;
  notes?: string | undefined;
}

/** A person's notes can say who something is for, and the recipe is public. */
async function withNamesFlagged(env: Env, draft: ReadRecipes, notes = ''): Promise<ReadRecipes> {
  if (notes === '') return draft;
  const { household } = await getHousehold(env);
  return { ...draft, flags: [...draft.flags, ...namesSomebody(draft, household)] };
}

export const capture: Job<Context> = async (input) => {
  const { env, model, text, context, images = [] } = input;
  const { link, notes } = context;
  if (!link && images.length === 0 && !text) {
    throw new ApiError('invalid', 'Give a link, a photo or a description.');
  }
  const books = await library(env);
  const foods = books.foodSafety?.foods ?? {};
  const page = link ? await readPage(link) : undefined;
  const read = await askModel(env, model, {
    job: 'capture',
    text,
    images,
    facts: {
      page,
      notes: notes === '' ? undefined : notes,
      ...formatFacts(books),
      foods: Object.keys(foods),
      foodsToSear: Object.keys(foods).filter((id) => foods[id]?.sear),
    },
    shape: newRecipes,
    judge: (answer) => judgeNewRecipes(answer, books, (said) => withSource(said, link, page)),
  });
  const draft = await withNamesFlagged(env, read, notes);
  const source = { link, text: text || undefined, notes, images };
  return { draft: { id: await addDraft(env, { ...draft, source, isExample: model.isExample }) } };
};
