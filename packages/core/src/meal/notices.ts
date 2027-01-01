/** What a person should know about a plan that does not stop it. */
import { lookup } from '../lookup.ts';
import type { Recipe, RecipeMap } from '../types.ts';
import { applies, type Chosen } from './choose.ts';
import type { ServedRecipe } from './eaters.ts';
import { goAheadOfChecks } from './safety.ts';
import { feeds } from './scale.ts';
import { hasFixedAmounts } from './fixed-amounts.ts';

export interface Notice {
  kind:
    | 'choice-assumed'
    | 'too-few-portions'
    | 'fixed-amounts'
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

const tooFew: Finder = ({ written, recipe, uses }) => {
  const eating = Math.max(0, ...uses.map(({ headCount }) => headCount));
  const fed = feeds(written, recipe, eating);
  if (fed >= eating) return [];
  const message = `${recipe.name} makes enough for ${fed}, and ${eating} are eating.`;
  return [{ kind: 'too-few-portions', message }];
};

const fixedAmounts: Finder = ({ written, recipe, uses }) => {
  const eating = Math.max(0, ...uses.map(({ headCount }) => headCount));
  const fed = feeds(written, recipe, eating);
  if (eating === 0 || fed <= eating || !hasFixedAmounts(recipe)) return [];
  const message = `${recipe.name} keeps its amounts as written, for ${fed}, and ${eating} are eating.`;
  return [{ kind: 'fixed-amounts', message }];
};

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
  partNotAwaited,
  checkNotAwaited,
];

export const noticesFor = (used: readonly Used[]): Notice[] =>
  used.flatMap((one) =>
    FINDERS.flatMap((find) => find(one)).map((found) => ({ ...found, recipeId: one.recipe.id })),
  );

/** The recipe as written, for comparing with how this meal has it. */
export const asWritten = (recipe: Recipe, written: RecipeMap): Recipe =>
  lookup(written, recipe.id) ?? recipe;
