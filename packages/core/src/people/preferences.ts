import { lookup } from '../lookup.ts';
import type {
  Choice,
  Choices,
  Coming,
  Household,
  Plan,
  Preference,
  Recipe,
  RecipeMap,
} from '../types.ts';
import { eatersOf, isAbout, type Eater } from './eaters.ts';
import { recipesIn } from './recipes-in.ts';

export type UndecidedReason = 'no-preference' | 'preferences-disagree';

/** People whose option is not known. They are counted under the choice's first option. */
export interface Undecided {
  recipeId: string;
  choiceId: string;
  headCount: number;
  reason: UndecidedReason;
}

export interface CountedPlan {
  plan: Plan;
  undecided: Undecided[];
}

interface People {
  recipes: RecipeMap;
  household: Household;
  coming: Coming;
}

/** Which of someone's preferences count first: their own before a group's, a recipe before a kind. */
const LEVELS: readonly ((preference: Preference, eater: Eater) => boolean)[] = [
  ({ who, recipe }, { personId }) => who === personId && recipe !== undefined,
  ({ who }, { personId }) => who === personId,
  ({ who, recipe }, { groupIds }) => groupIds.includes(who) && recipe !== undefined,
  ({ who }, { groupIds }) => groupIds.includes(who),
];

function preferredOption(
  eater: Eater,
  relevant: readonly Preference[],
): { option: string } | { reason: UndecidedReason } {
  for (const counts of LEVELS) {
    const liked = relevant.filter((preference) => counts(preference, eater));
    const [option, another] = new Set(liked.map((preference) => preference.option));
    if (another !== undefined) return { reason: 'preferences-disagree' };
    if (option !== undefined) return { option };
  }
  return { reason: 'no-preference' };
}

/** What has been said about this choice, leaving out options it does not have. */
const aboutChoice = ({ preferences }: Household, recipe: Recipe, choice: Choice) =>
  preferences.filter(
    (preference) =>
      (preference.recipe === undefined
        ? preference.kind === choice.kind
        : preference.recipe === recipe.id) &&
      choice.options.some(({ id }) => id === preference.option),
  );

function countChoice(recipe: Recipe, choice: Choice, eaters: Eater[], household: Household) {
  const relevant = aboutChoice(household, recipe, choice);
  const counts: Record<string, number> = {};
  const unsure = new Map<UndecidedReason, number>();
  for (const eater of eaters) {
    const answer = preferredOption(eater, relevant);
    if ('reason' in answer) unsure.set(answer.reason, (unsure.get(answer.reason) ?? 0) + 1);
    const option = 'option' in answer ? answer.option : (choice.options[0]?.id ?? '');
    counts[option] = (counts[option] ?? 0) + 1;
  }
  const undecided = [...unsure].map(([reason, headCount]) => ({
    ...{ recipeId: recipe.id, choiceId: choice.id },
    ...{ headCount, reason },
  }));
  return { counts, undecided };
}

/** What whoever is eating likes. Without `coming`, everybody listed counts. */
export function preferencesThatCount(household: Household, coming?: Coming): Preference[] {
  if (!coming) return household.preferences;
  const eaters = eatersOf(coming, household);
  // A group can be picked before anybody has said who is in it.
  return household.preferences.filter(
    ({ who }) => coming.ids.includes(who) || eaters.some((eater) => isAbout(who, eater)),
  );
}

/** The choices made once for a dish, without the ones counted person by person. */
function withoutCounts(choices: Choices = {}): Choices {
  const kept = Object.entries(choices).map(
    ([recipeId, made]) =>
      [
        recipeId,
        Object.fromEntries(Object.entries(made).filter(([, chosen]) => typeof chosen === 'string')),
      ] as const,
  );
  return Object.fromEntries(kept.filter(([, made]) => Object.keys(made).length > 0));
}

/** Counts every split choice the plan has not already made. */
function fillCounts(plan: Plan, { recipes, household, coming }: People): CountedPlan {
  const eaters = eatersOf(coming, household);
  const choices: Choices = { ...plan.choices };
  const undecided: Undecided[] = [];
  for (const recipe of recipesIn(plan, recipes)) {
    for (const choice of recipe.choices ?? []) {
      const made = lookup(choices, recipe.id);
      if (!choice.split || lookup(made, choice.id) !== undefined) continue;
      const counted = countChoice(recipe, choice, eaters, household);
      choices[recipe.id] = { ...made, [choice.id]: counted.counts };
      undecided.push(...counted.undecided);
    }
  }
  return {
    plan: Object.keys(choices).length > 0 ? { ...plan, choices } : plan,
    undecided,
  };
}

/** The plan with its head count, and every split choice, worked out from who is coming. */
export function countComing(plan: Plan, people: People): CountedPlan {
  const headCount = eatersOf(people.coming, people.household).length;
  return fillCounts({ ...plan, headCount, choices: withoutCounts(plan.choices) }, people);
}

/**
 * The plan with only its missing split choices counted, for when dishes are added. A head count
 * changed by hand no longer matches who is coming, so then nothing is guessed.
 */
export function countMissing(plan: Plan, people: People): CountedPlan {
  const matches = eatersOf(people.coming, people.household).length === plan.headCount;
  return matches ? fillCounts(plan, people) : { plan, undecided: [] };
}
