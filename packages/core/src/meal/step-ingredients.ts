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
  /** Other steps use it too. The quantity is for all of them together, not for this one. */
  shared?: true;
  /** An earlier step of the same dish took the same amount, so it is likely out already. */
  again?: true;
}

interface Used {
  step: Pick<Step, 'id' | 'uses' | 'when'>;
  batch?: { of: number };
}

interface Using {
  options: readonly ChosenOption[];
  /** Every step of the recipe that is done at this meal. */
  all: readonly Used[];
}

/** Someone cooking the soft half needs the soft half's quantity, not all of it. */
const shareFor = ({ shares }: ScaledIngredient, options: Using['options']) =>
  shares?.find((one) =>
    options.some(
      ({ choiceId, optionId }) => choiceId === one.choiceId && optionId === one.optionId,
    ),
  );

/**
 * Who else the quantity is for. A recipe says which steps use a thing, and not how much of it each
 * takes, so what several steps use can only be given as their total.
 */
function sharingOf(id: string, all: readonly Used[]): Pick<StepIngredient, 'shared' | 'batches'> {
  const users = all.filter(({ step }) => step.uses?.includes(id));
  const batches = users.find(({ batch }) => batch)?.batch?.of;
  const isShared = new Set(users.map(({ step }) => step.id)).size > 1;
  return { ...(isShared && { shared: true }), ...(batches !== undefined && { batches }) };
}

/** `scaled` is everything the step's recipe needs at this meal. */
export function stepIngredients(
  { uses = [] }: Pick<Step, 'uses'>,
  scaled: readonly ScaledIngredient[],
  { options, all }: Using,
): StepIngredient[] {
  return scaled
    .filter(({ id }) => uses.includes(id))
    .map((ingredient) => {
      const { id, item, unit, amount } = ingredient;
      const share = shareFor(ingredient, options);
      const quantity = share?.quantity ?? ingredient.quantity;
      // A share is only for the steps of the people who chose that option.
      const sharers = share
        ? all.filter(({ step }) => step.when?.[share.choiceId] === share.optionId)
        : all;
      return {
        ...{ id, item },
        ...(quantity !== undefined && { quantity }),
        ...(unit !== undefined && { unit }),
        ...(amount !== undefined && { amount }),
        ...sharingOf(id, sharers),
      };
    });
}
