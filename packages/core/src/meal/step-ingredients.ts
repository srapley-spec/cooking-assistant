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
  /** Only part of what the recipe has of it: this step's own share, which is no total. */
  part?: true;
  /** An earlier step of the same dish took the same amount, so it is likely out already. */
  again?: true;
}

interface Used {
  step: Pick<Step, 'id' | 'uses' | 'when'>;
  batch?: { of: number };
}

interface Using {
  /** How much of each ingredient the recipe is written with, which a step's own share is part of. */
  written?: Readonly<Record<string, number | undefined>>;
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

/**
 * A step's own share of what is at this meal: the same part of it as of what the recipe is written
 * with, so that 100 of 150g is two thirds of whatever the meal needs.
 */
function takenOf(
  { takes = {} }: Pick<Step, 'takes'>,
  { id, quantity }: { id: string; quantity?: number | undefined },
  written: Using['written'] = {},
): number | undefined {
  const [taken, whole] = [takes[id], written[id]];
  if (taken === undefined || quantity === undefined || !whole) return undefined;
  return (quantity * taken) / whole;
}

/** `scaled` is everything the step's recipe needs at this meal. */
export function stepIngredients(
  step: Pick<Step, 'uses' | 'takes'>,
  scaled: readonly ScaledIngredient[],
  { options, all, written }: Using,
): StepIngredient[] {
  const { uses = [] } = step;
  return scaled
    .filter(({ id }) => uses.includes(id))
    .map((ingredient) => {
      const { id, item, unit, amount } = ingredient;
      const share = shareFor(ingredient, options);
      const among = share?.quantity ?? ingredient.quantity;
      const taken = takenOf(step, { id, quantity: among }, written);
      const quantity = taken ?? among;
      // A share is only for the steps of the people who chose that option.
      const sharers = share
        ? all.filter(({ step }) => step.when?.[share.choiceId] === share.optionId)
        : all;
      return {
        ...{ id, item },
        ...(quantity !== undefined && { quantity }),
        ...(unit !== undefined && { unit }),
        ...(amount !== undefined && { amount }),
        // Its own share is for this step alone, so it is no total of anything.
        ...(taken === undefined ? sharingOf(id, sharers) : { part: true as const }),
      };
    });
}
