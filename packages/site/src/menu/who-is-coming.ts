/** Who is coming, and what that does to the numbers, worked out as the names are picked. */
import {
  countComing,
  usualTable,
  type Coming,
  type Household,
  type RecipeMap,
  type UndecidedReason,
} from '@cooking-assistant/core';
import type { Option } from '../components/choices.tsx';
import { count } from '../format/words.ts';
import { toPlan, type MealDraft } from './meal-draft.ts';
import type { MealSource } from './meal-source.ts';

export const NOBODY: Coming = { ids: [], others: 0 };

export function withComing(draft: MealDraft, id: string, on: boolean): MealDraft {
  const coming = draft.coming ?? NOBODY;
  const ids = coming.ids.filter((one) => one !== id);
  return { ...draft, coming: { ...coming, ids: on ? [...ids, id] : ids } };
}

/** Leaves out anyone taken off the list since, whom nobody could now unpick. */
export function onlyListed(draft: MealDraft, household: Household): MealDraft {
  const { coming } = draft;
  if (!coming) return draft;
  const listed = invitable(household).map(({ id }) => id);
  return { ...draft, coming: { ...coming, ids: coming.ids.filter((id) => listed.includes(id)) } };
}

/** A new meal starts with whoever usually eats here, for a person to change. */
export function withUsual(draft: MealDraft, household: Household | null): MealDraft {
  const coming = household && usualTable(household);
  return coming && coming.ids.length > 0 ? { ...draft, coming } : draft;
}

export const withOthers = (draft: MealDraft, others: number): MealDraft => ({
  ...draft,
  coming: { ...(draft.coming ?? NOBODY), others },
});

/** Groups first: one tap for several people. */
export const invitable = ({ groups, people }: Household): Option[] =>
  [...groups, ...people].map(({ id, name }) => ({ id, label: name }));

const REASONS: Record<UndecidedReason, string> = {
  'no-preference': 'with no preference recorded',
  'preferences-disagree': 'in groups that disagree',
};

export interface Counted {
  headCount: number;
  /** "Example carrots, how cooked: Crunchy 4, Soft 2". */
  lines: string[];
  undecided: string[];
}

/** Counting needs a whole plan, which has an id once it is saved. */
const NOT_SAVED = 'not-saved';

interface Meal {
  menu: MealSource;
  draft: MealDraft;
  recipes: RecipeMap;
  household: Household;
}

/** Null until somebody is named: the head count is then a plain number. */
export function countNamed({ menu, draft, recipes, household }: Meal): Counted | null {
  const { coming } = draft;
  if (!coming || coming.ids.length === 0) return null;
  const plan = { ...toPlan(menu, draft, recipes), id: NOT_SAVED };
  const { plan: counted, undecided } = countComing(plan, { recipes, household, coming });
  const describe = (recipeId: string, choiceId: string) => {
    const recipe = recipes[recipeId];
    const choice = recipe?.choices?.find(({ id }) => id === choiceId);
    const about = [recipe?.name ?? recipeId, choice?.label.toLowerCase()].filter(Boolean);
    return { about: about.join(', '), options: choice?.options ?? [] };
  };
  return {
    headCount: counted.headCount,
    lines: Object.entries(counted.choices ?? {}).flatMap(([recipeId, choices]) =>
      Object.entries(choices).flatMap(([choiceId, chosen]) => {
        if (typeof chosen === 'string') return [];
        const { about, options } = describe(recipeId, choiceId);
        const split = options
          .filter(({ id }) => (chosen[id] ?? 0) > 0)
          .map(({ id, label }) => `${label} ${chosen[id] ?? 0}`);
        return [`${about}: ${split.join(', ')}`];
      }),
    ),
    undecided: undecided.map(({ recipeId, choiceId, headCount, reason }) => {
      const { about, options } = describe(recipeId, choiceId);
      const who = count(headCount, 'person', 'people');
      return `${about}: ${who} ${REASONS[reason]}, counted as ${options[0]?.label ?? 'the first option'}.`;
    }),
  };
}
