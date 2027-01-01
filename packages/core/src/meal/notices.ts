/** What a person should know about a plan that does not stop it. */
import type { Recipe } from '../types.ts';
import { applies, type Chosen } from './choose.ts';
import type { ServedRecipe } from './eaters.ts';
import { goAheadOfChecks } from './safety.ts';
import { flatten } from './resolve.ts';
import { hasFixedAmounts } from './fixed-amounts.ts';
import { isMadeToASize, portionsAsked } from './how-much.ts';
import { batchesIn } from './portions.ts';

export interface Notice {
  kind:
    | 'choice-assumed'
    | 'too-few-portions'
    | 'fixed-amounts'
    | 'another-size'
    | 'ask-how-much'
    | 'nobody-having'
    | 'part-not-awaited'
    | 'check-not-awaited';
  recipeId: string;
  message: string;
}

/** One recipe the plan uses, with everything a notice about it may need. */
export interface Used {
  written: Recipe;
  recipe: Recipe;
  chosen: Chosen;
  /** Each place it appears in the meal. None if nobody is having it. */
  uses: ServedRecipe[];
}

type Finder = (used: Used) => { kind: Notice['kind']; message: string }[];

const assumed: Finder = ({ recipe, chosen }) =>
  chosen.assumed.map(({ label, option }) => ({
    kind: 'choice-assumed',
    message: `${recipe.name}: "${label}" was not chosen, so this plan uses "${option}".`,
  }));

const nobodyHaving: Finder = ({ recipe, uses }) =>
  uses.length > 0
    ? []
    : [
        {
          kind: 'nobody-having',
          message: `Nobody is counted as having ${recipe.name}, so it is left out of this plan.`,
        },
      ];

/** The place where most of it is wanted. */
const mostWanted = (uses: readonly ServedRecipe[]): ServedRecipe | undefined =>
  uses.toSorted((one, other) => other.wanted - one.wanted)[0];

const tooFew: Finder = ({ recipe, uses }) => {
  const most = mostWanted(uses);
  if (!most || most.makes >= most.wanted) return [];
  const { headCount, makes, wanted } = most;
  const need = wanted === headCount ? `${headCount} are eating` : `${Math.ceil(wanted)} are needed`;
  const message = `${recipe.name} makes enough for ${Math.floor(makes)}, and ${need}.`;
  return [{ kind: 'too-few-portions', message }];
};

const inside = ({ parts }: ServedRecipe): Recipe[] =>
  parts.flatMap(flatten).map((part) => part.recipe);

/** An amount rounded to what a scale can weigh is not another size. */
const ROUNDING = 0.001;

const sizeChange = ({ makes, usual }: ServedRecipe): number => Math.abs(makes / usual - 1);

/** Whether a person asked for more or less than would be made anyway, and it can be done. */
const isResized = (use: ServedRecipe): boolean =>
  portionsAsked(use.recipe, use.asked, use.wanted) !== undefined && sizeChange(use) > ROUNDING;

/** A number of portions to read out: two of three batches of 4 are for about 3. */
const roughly = (portions: number): number => Math.max(1, Math.round(portions));

/** Less of a change than this, in either direction, suits the same tin and times. */
const NOTICEABLE = 0.1;

const isAnotherSize = (most: ServedRecipe): boolean =>
  isResized(most) && sizeChange(most) >= NOTICEABLE;

const fixedAmounts: Finder = ({ recipe, uses }) => {
  const most = mostWanted(uses);
  if (!most || most.makes <= most.wanted || isResized(most)) return [];
  if (!hasFixedAmounts(recipe, inside(most))) return [];
  const message = `${recipe.name} keeps its amounts as written, for ${roughly(most.makes)}, and ${most.headCount} are eating.`;
  return [{ kind: 'fixed-amounts', message }];
};

/** Amounts can be changed by sums. A tin, and how long the middle takes to cook, cannot. */
const anotherSize: Finder = ({ recipe, uses }) => {
  const most = mostWanted(uses);
  if (!most || !isAnotherSize(most) || !isMadeToASize(recipe, inside(most))) return [];
  const isLess = most.makes < most.usual;
  const usual = roughly(most.usual);
  const makes = roughly(most.makes);
  const portions = makes === usual ? '' : `: for about ${makes}, not ${usual}`;
  const size = `${recipe.name} is ${isLess ? 'smaller' : 'bigger'} than usual${portions}.`;
  const batches = batchesIn(recipe);
  const what = batches
    ? `It still says ${batches} batches, and the times for those: make ${isLess ? 'fewer' : 'more'}, each the size it was.`
    : `Its tin or dish and its times are still the ones for ${usual}: use a ${isLess ? 'smaller one and check it early' : 'bigger one, or two, and allow longer'}.`;
  return [{ kind: 'another-size', message: `${size} ${what}` }];
};

/** The ingredient was taken out, or is no longer measured, after a person sized the dish by it. */
const askHowMuch: Finder = ({ recipe, uses }) =>
  uses.some(({ asked, wanted }) => asked && portionsAsked(recipe, asked, wanted) === undefined)
    ? [
        {
          kind: 'ask-how-much',
          message: `${recipe.name} has changed since you said how much to make, so its amounts are the usual ones. Say again how much to make.`,
        },
      ]
    : [];

/** A part with no times of its own, that nothing waits for, ends at serving whatever it is for. */
const partNotAwaited: Finder = ({ recipe, chosen, uses }) => {
  const steps = recipe.steps.filter(({ when }) => applies(when, chosen.selection));
  if (steps.length === 0) return [];
  const awaited = steps.flatMap(({ after = [] }) => after.map((id) => id.split('/')[0]));
  const parts = (uses[0]?.parts ?? []).map((part) => part.recipe);
  return parts
    .filter(({ id, steps: own }) => own.length > 0 && !awaited.includes(id))
    .filter(({ steps: own }) => !own.some(({ anchor }) => anchor))
    .map(({ name }) => ({
      kind: 'part-not-awaited',
      message: `No step of ${recipe.name} waits for ${name}, so it is planned to finish at serving.`,
    }));
};

const checkNotAwaited: Finder = ({ written, recipe }) =>
  goAheadOfChecks(written, recipe).map(({ step, check }) => ({
    kind: 'check-not-awaited',
    message: `${recipe.name}: “${step.text}” no longer waits for the temperature check in “${check.text}”.`,
  }));

const FINDERS: readonly Finder[] = [
  assumed,
  nobodyHaving,
  tooFew,
  fixedAmounts,
  anotherSize,
  askHowMuch,
  partNotAwaited,
  checkNotAwaited,
];

export const noticesFor = (used: readonly Used[]): Notice[] =>
  used.flatMap((one) =>
    FINDERS.flatMap((find) => find(one)).map((found) => ({ ...found, recipeId: one.recipe.id })),
  );
