/**
 * Whether a cook could follow a recipe with no questions: each step's own amounts, what to set
 * an oven to, when to look and how to tell it is done. The recipe's format cannot say these;
 * a recipe can be valid and still leave the cook to guess.
 */
import type { Problem } from '../problem.ts';
import type { Kitchen, Recipe } from '../types.ts';
import { rules } from './rules.ts';

export interface FollowProblem extends Problem {
  /** The rule it breaks, as named in docs/stories/simulated-cooks.md. */
  rule: string;
}

export const FOLLOW_RULES: readonly string[] = Object.keys(rules);

/** Everything in this recipe that leaves a cook in this kitchen to guess. */
export const followProblems = (recipe: Recipe, kitchen: Kitchen): FollowProblem[] =>
  Object.entries(rules).flatMap(([rule, find]) =>
    find(recipe, kitchen).map((problem) => ({ rule, ...problem })),
  );
