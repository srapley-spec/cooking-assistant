/** What to have ready for one step, scaled to the people eating. */
import type { Step } from '../types.ts';
import type { ChosenOption } from './choose.ts';
import { isUncut } from './fixed-amounts.ts';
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
  step: Pick<Step, 'id' | 'uses' | 'when' | 'takes'>;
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

/** Near enough to all of it that what is left would be nothing a cook could measure. */
const ALL = 0.999;

/** To three figures, which is as finely as a kitchen measures: 100.005g is 100g. */
const measurable = (amount: number): number => Number(amount.toPrecision(3));

/** Steps for the same people, which share out the same food between them. */
const sameWhen = (one: Step['when'], other: Step['when']): boolean =>
  JSON.stringify(one ?? {}) === JSON.stringify(other ?? {});

/**
 * A step's own share of what there is at this meal. The shares are cut one after another from the
 * whole, in the order of the steps, so that they are amounts a cook can measure (whole eggs) and
 * still come to what there is.
 */
function takenOf(
  step: Used['step'],
  ingredient: { id: string; quantity?: number | undefined; whole: boolean },
  all: readonly Used[],
): number | undefined {
  const { id, quantity, whole } = ingredient;
  const own = step.takes?.[id];
  if (own === undefined || quantity === undefined) return undefined;
  const takers = [...new Map(all.map((one) => [one.step.id, one.step])).values()].filter(
    (one) => one.takes?.[id] !== undefined && sameWhen(one.when, step.when),
  );
  const earlier = takers.slice(
    0,
    Math.max(
      0,
      takers.findIndex((one) => one.id === step.id),
    ),
  );
  const before = earlier.reduce((sum, one) => sum + (one.takes?.[id] ?? 0), 0);
  const upTo = (part: number): number => {
    if (part >= ALL) return quantity;
    return whole ? Math.round(quantity * part) : measurable(quantity * part);
  };
  return measurable(upTo(before + own) - upTo(before));
}

/** How an amount is said, whoever it is for. */
const said = ({ id, item, unit, amount }: ScaledIngredient, quantity: number | undefined) => ({
  ...{ id, item },
  ...(quantity !== undefined && { quantity }),
  ...(unit !== undefined && { unit }),
  ...(amount !== undefined && { amount }),
});

/** `scaled` is everything the step's recipe needs at this meal. */
export function stepIngredients(
  step: Used['step'],
  scaled: readonly ScaledIngredient[],
  { options, all }: Using,
): StepIngredient[] {
  const { uses = [] } = step;
  return scaled
    .filter(({ id }) => uses.includes(id))
    .flatMap((ingredient): StepIngredient[] => {
      const share = shareFor(ingredient, options);
      const among = share?.quantity ?? ingredient.quantity;
      const about = { id: ingredient.id, quantity: among, whole: isUncut(ingredient) };
      const taken = takenOf(step, about, all);
      // Its own share is for this step alone, so it is no total of anything. Its share of so few
      // eggs can come to none, and then there is nothing to say.
      if (taken !== undefined) {
        return taken > 0 ? [{ ...said(ingredient, taken), part: true }] : [];
      }
      // A share is only for the steps of the people who chose that option.
      const sharers = share
        ? all.filter((one) => one.step.when?.[share.choiceId] === share.optionId)
        : all;
      return [{ ...said(ingredient, among), ...sharingOf(ingredient.id, sharers) }];
    });
}
