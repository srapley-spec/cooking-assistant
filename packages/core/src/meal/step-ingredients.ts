/** What to have ready for one step, scaled to the people eating. */
import type { Step } from '../types.ts';
import type { ChosenOption } from './choose.ts';
import type { ScaledIngredient } from './scale.ts';

/** One thing a step uses, and how much of it. The amounts are as in a recipe. */
export interface StepIngredient {
  id: string;
  item: string;
  quantity?: number;
  unit?: string;
  /** In words, where there is no number: "to taste". */
  amount?: string;
  /** Set when the quantity is for this many batches together, and not for one step's batch. */
  batches?: number;
  /** An earlier step of the same dish took the same amount, so it is likely out already. */
  again?: true;
}

interface Using {
  options: readonly ChosenOption[];
  batches?: number | undefined;
}

/** Someone cooking the soft half needs the soft half's quantity, not all of it. */
function quantityFor({ quantity, shares }: ScaledIngredient, { options }: Using) {
  const share = shares?.find((one) =>
    options.some(
      ({ choiceId, optionId }) => choiceId === one.choiceId && optionId === one.optionId,
    ),
  );
  return share?.quantity ?? quantity;
}

/** `scaled` is everything the step's recipe needs at this meal. */
export function stepIngredients(
  { uses = [] }: Pick<Step, 'uses'>,
  scaled: readonly ScaledIngredient[],
  using: Using,
): StepIngredient[] {
  const { batches } = using;
  return scaled
    .filter(({ id }) => uses.includes(id))
    .map((ingredient) => {
      const { id, item, unit, amount } = ingredient;
      const quantity = quantityFor(ingredient, using);
      return {
        ...{ id, item },
        ...(quantity !== undefined && { quantity }),
        ...(unit !== undefined && { unit }),
        ...(amount !== undefined && { amount }),
        ...(batches !== undefined && { batches }),
      };
    });
}
