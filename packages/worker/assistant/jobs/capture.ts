/** Reads a recipe from a page, a photo or a description into a draft for a person to check. */
import type { Problem, Recipe } from '@cooking-assistant/core';
import * as z from 'zod';
import { readPage, type Page } from '../../adapters/web-page.ts';
import { ApiError } from '../../api/api-error.ts';
import { library } from '../../data/library.ts';
import { getHousehold } from '../../store/household.ts';
import {
  claimReading,
  dropReading,
  finishReading,
  readingKey,
  refreshReading,
} from '../../store/readings.ts';
import config from '../../config/assistant.json';
import type { Env } from '../../env.ts';
import { addDraft } from '../../store/drafts.ts';
import { askModel, type Judged } from '../ask.ts';
import { equipmentAtHome } from '../facts.ts';
import type { Job } from '../job.ts';
import { kitchenGaps } from '../kitchen-fit.ts';
import { namesSomebody } from '../names-somebody.ts';
import { NOBODY, pseudonyms } from '../pseudonyms.ts';
import { uncheckedFoods } from '../temperatures.ts';
import {
  formatFacts,
  judgeNewRecipes,
  newRecipes,
  today,
  type ReadRecipes,
} from '../new-recipes.ts';

/** Meat in it that no step checks is pointed out, because most sources give only a time. */
const answerShape = newRecipes.extend({ foodsUsed: z.array(z.string()).default([]) });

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

/**
 * A person's notes can say who something is for. The model is given a made-up word in place of
 * each name from People, and the recipe is public, so neither the word nor the name may be in it.
 */
async function namesIn(env: Env, notes = '') {
  if (notes === '') return { said: undefined, wrongIn: () => [], flagsOn: () => [] };
  const { household } = await getHousehold(env);
  const { hide, repeatedIn } = pseudonyms(household ?? NOBODY);
  return {
    said: hide(notes),
    wrongIn: repeatedIn,
    flagsOn: (draft: ReadRecipes) => namesSomebody(draft, household),
  };
}

/** What the model said, refused if it repeats a word that stands for a person. */
function judged(answer: Judged<ReadRecipes>, wrongIn: (answer: unknown) => Problem[]) {
  if (!answer.ok) return answer;
  const errors = wrongIn(answer.value);
  return errors.length > 0 ? { ok: false as const, errors } : answer;
}

const readRecipe: Job<Context> = async (input) => {
  const { env, model, text, context, images = [] } = input;
  const { link, notes } = context;
  if (!link && images.length === 0 && !text) {
    throw new ApiError('invalid', 'Give a link, a photo or a description.');
  }
  const books = await library(env);
  const foods = books.foodSafety?.foods ?? {};
  const page = link ? await readPage(link) : undefined;
  const names = await namesIn(env, notes);
  const home = await equipmentAtHome(env);
  const read = await askModel(env, model, {
    job: 'capture',
    text,
    images,
    facts: {
      page,
      notes: names.said,
      ...formatFacts(books),
      ...home,
      foods: Object.keys(foods),
      foodsToSear: Object.keys(foods).filter((id) => foods[id]?.sear),
    },
    shape: answerShape,
    judge({ foodsUsed, ...answer }) {
      const checked = judged(
        judgeNewRecipes(answer, books, (said) => withSource(said, link, page)),
        names.wrongIn,
      );
      if (!checked.ok) return checked;
      const { recipe, parts, flags } = checked.value;
      const unchecked = uncheckedFoods(foodsUsed, [recipe, ...parts], books.foodSafety);
      const gaps = kitchenGaps(checked.value, home);
      return {
        ok: true,
        value: { ...checked.value, flags: [...flags, ...unchecked, ...gaps.flags] },
        better: gaps.better,
      };
    },
  });
  const draft = { ...read, flags: [...read.flags, ...names.flagsOn(read)] };
  const source = { link, text: text || undefined, notes, images };
  return { draft: { id: await addDraft(env, { ...draft, source, isExample: model.isExample }) } };
};

const STILL_READING =
  'This is still being read. It should be with the drafts waiting for you in a few minutes.';

/**
 * Reading takes minutes, and may go on after the app has stopped waiting. So the same thing sent
 * again, while it is being read or while its draft waits, leads to that draft. A different note
 * is a different thing, and so is anything sent after the draft was saved or thrown away.
 */
export const capture: Job<Context> = async (input) => {
  const { env, text, context, images = [] } = input;
  const key = await readingKey([text, context.link, context.notes, images]);
  const { refreshSeconds, giveUpAfterSeconds } = config.reading;
  const claim = await claimReading(env, key, giveUpAfterSeconds * 1000);
  if (claim.state === 'made') return { draft: { id: claim.draft } };
  if (claim.state === 'reading') throw new ApiError('conflict', STILL_READING);
  // If the Worker is stopped part-way this stops too, and the reading is soon given up.
  const stillGoing = setInterval(() => void refreshReading(env, key), refreshSeconds * 1000);
  try {
    const made = await readRecipe(input);
    if (made.draft) await finishReading(env, key, made.draft.id);
    return made;
  } finally {
    clearInterval(stillGoing);
    await dropReading(env, key);
  }
};
