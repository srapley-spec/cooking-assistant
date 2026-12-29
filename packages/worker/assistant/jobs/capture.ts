/** Reads a recipe from a page, a photo or a description into a draft for a person to check. */
import type { Recipe } from '@cooking-assistant/core';
import { readPage, type Page } from '../../adapters/web-page.ts';
import { ApiError } from '../../api/api-error.ts';
import { library } from '../../data/library.ts';
import { addDraft } from '../../store/drafts.ts';
import { askModel } from '../ask.ts';
import type { Job } from '../job.ts';
import { formatFacts, judgeNewRecipes, newRecipes, today } from '../new-recipes.ts';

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
      ...formatFacts(books),
      foods: Object.keys(foods),
      foodsToSear: Object.keys(foods).filter((id) => foods[id]?.sear),
    },
    shape: newRecipes,
    judge: (answer) => judgeNewRecipes(answer, books, (said) => withSource(said, link, page)),
  });
  const source = { link, text: text || undefined, images };
  return { draft: { id: await addDraft(env, { ...draft, source, isExample: model.isExample }) } };
};
