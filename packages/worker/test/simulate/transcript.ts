/** What a simulated cook saw and did, minute by minute. Every check reads one of these. */
import type { AlertState, CookState, CookStep, Recipe } from '@cooking-assistant/core';
import type { Meal } from './meals.ts';

export interface Moment {
  minute: number;
  /** What every screen was told at the end of this minute. */
  state: CookState;
  /** The alerts a device sounded in this minute: those now due that it had not sounded before. */
  sounded: AlertState[];
  /** The steps the cook said were done in this minute. */
  marked: string[];
  /** The steps the cook skipped in this minute. */
  skipped: string[];
}

export interface Transcript {
  meal: Meal;
  recipes: Recipe[];
  /** The cook as it started, before anything was done. */
  first: CookState;
  moments: Moment[];
  /** When each probe of the pretend kitchen crossed its target, by step id, in minutes. */
  crossed: Record<string, number>;
  /** The timer the cook added, if they did: its step, and the minute they added it in. */
  added?: { id: string; minute: number } | undefined;
  /** What ending the cook answered. */
  finishStatus: number;
}

/** A check: what is wrong, one sentence each. Nothing wrong is an empty list. */
export type Check = (transcript: Transcript) => string[];

/**
 * Whether the cook goes at the cook's own pace: nothing is timed until somebody begins it. Read
 * loosely, so that this holds on a Worker from before there was such a thing.
 */
export const isOwnPace = ({ rules }: CookState): boolean =>
  (rules as { pace?: string }).pace === 'own';

const byStart = (a: CookStep, b: CookStep) => a.start.localeCompare(b.start);

/** The steps in the order a cook meets them: as listed at their own pace, else by the clock. */
export const inShownOrder = (state: CookState): CookStep[] =>
  isOwnPace(state) ? state.steps : state.steps.toSorted(byStart);

export const last = ({ moments, first }: Transcript): CookState => moments.at(-1)?.state ?? first;

/** The step of a recipe that a step of the cook came from. */
export function written({ recipes }: Pick<Transcript, 'recipes'>, stepId: string) {
  const [recipeId, id] = stepId.split('/');
  const recipe = recipes.find((one) => one.id === recipeId);
  return { recipe, step: recipe?.steps.find((one) => one.id === id) };
}
