/** Makes up a recipe nobody has cooked, as a draft for a person to check. */
import type { HowMuchWanted } from '@cooking-assistant/core';
import { library } from '../../data/library.ts';
import { addDraft } from '../../store/drafts.ts';
import { askModel } from '../ask.ts';
import { cupboardAtHome } from '../cupboard.ts';
import { brokenNeeds, howMany, whoIsEating, type Discussed } from '../eating.ts';
import { equipmentAtHome, needsWithoutNames } from '../facts.ts';
import type { Job } from '../job.ts';
import { leftOut } from '../made-to-be.ts';
import { judgeMadeUp, madeUpRecipes } from '../made-up.ts';
import { formatFacts } from '../new-recipes.ts';
import { pastMeals } from '../past-meals.ts';
import { NOBODY, pseudonyms } from '../pseudonyms.ts';
import { tastesOf } from '../tastes.ts';
import { howMuchFacts } from '../wanted-size.ts';

interface Asked extends Discussed {
  /** An older copy of the site does not ask. */
  howMuch?: HowMuchWanted | undefined;
}

export const invent: Job<Asked> = async (input) => {
  const { env, model, text, context } = input;
  const books = await library(env);
  const eating = await whoIsEating(env, context.coming);
  const needs = needsWithoutNames(eating.household, eating.coming);
  const { hide } = pseudonyms(eating.household ?? NOBODY);
  const kitchen = await equipmentAtHome(env);
  const tastes = tastesOf(eating, books.recipes, hide);
  const size = howMuchFacts(context.howMuch, hide);
  const draft = await askModel(env, model, {
    job: 'invent',
    text: hide(text),
    said: context.said?.map((one) => ({ ...one, text: hide(one.text) })),
    facts: {
      ...formatFacts(books),
      ...needs,
      eating: howMany(eating),
      ...size,
      tastes,
      ...(await pastMeals(env, books, hide)),
      foods: books.foodSafety?.foods ?? {},
      ...kitchen,
      ...(await cupboardAtHome(env, eating)),
    },
    shape: madeUpRecipes,
    judge(answer) {
      const wrongIn = (recipes: Parameters<typeof brokenNeeds>[0]) => brokenNeeds(recipes, eating);
      const judged = judgeMadeUp(answer, {
        ...{ books, eating, tastes, kitchen, wrongIn },
        // The fixed example is the same whatever was asked for.
        howMuch: model.isExample ? undefined : size.howMuch,
      });
      if (!judged.ok) return judged;
      const { value } = judged;
      return { ...judged, value: { ...value, flags: [...leftOut(needs), ...value.flags] } };
    },
  });
  const source = { text, images: [] };
  const { coming, howMuch } = context;
  const kept = { ...draft, source, isExample: model.isExample, eating: coming, howMuch };
  return { draft: { id: await addDraft(env, kept) } };
};
