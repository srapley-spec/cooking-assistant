/** What to have ready for a step, scaled to the people eating. The plan and the cook both say it. */
import {
  planIngredients,
  type Plan,
  type PlannedIngredient,
  type PlannedStep,
  type RecipeMap,
} from '@cooking-assistant/core';
import { formatIngredient } from '../format/quantity.ts';

type NeedyStep = Pick<PlannedStep, 'recipeId' | 'dishId' | 'stepId' | 'options' | 'batch'>;

/** Someone cooking the soft half needs the soft half's quantity, not all of it. */
function forOptions(ingredient: PlannedIngredient, { options }: NeedyStep): PlannedIngredient {
  const share = ingredient.shares?.find((one) =>
    options.some(
      ({ choiceId, optionId }) => choiceId === one.choiceId && optionId === one.optionId,
    ),
  );
  return share ? { ...ingredient, quantity: share.quantity } : ingredient;
}

/** Recipes state quantities for every batch together, so a batch's step has to say that. */
const allBatches = ({ batch }: NeedyStep): string =>
  batch ? `, for all ${batch.of} batches` : '';

export type StepNeeds = (step: NeedyStep) => string[];

/** Works the whole meal out once, and answers for each step. */
export function stepNeeds(plan: Plan, recipes: RecipeMap): StepNeeds {
  const planned = planIngredients(plan, recipes);
  if (!planned.ok) return () => [];
  return (step) => {
    const recipe = recipes[step.recipeId ?? ''];
    const uses = recipe?.steps.find(({ id }) => id === step.stepId)?.uses ?? [];
    return planned.ingredients
      .filter(
        ({ recipeId, dishId, id }) =>
          recipeId === step.recipeId && dishId === step.dishId && uses.includes(id),
      )
      .map((ingredient) => formatIngredient(forOptions(ingredient, step)) + allBatches(step));
  };
}
