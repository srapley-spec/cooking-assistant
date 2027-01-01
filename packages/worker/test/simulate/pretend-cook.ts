/**
 * A pretend cook with one pair of hands. They do what the app shows, in the order it shows it,
 * one step at a time, and say so when each is done. They take a food out when its timer ends or
 * its probe says it is ready. They never do a step before the ones it waits for.
 */
import type { CookState, CookStep } from '@cooking-assistant/core';
import { passSeconds } from '../clock.ts';
import { pretendHouse } from './house.ts';
import { startMeal, type Started } from './kitchen.ts';
import { recipesOf, type Meal } from './meals.ts';
import type { Moment, Transcript } from './transcript.ts';

/** How long after the meal was to be eaten the simulation gives up, in minutes. */
const GIVE_UP_AFTER = 120;
const MINUTE_SECONDS = 60;
const DEFAULT_ACTIVE_MINUTES = 5;

const isOpen = ({ status }: CookStep) => status !== 'done' && status !== 'skipped';
const isShown = ({ status }: CookStep) => status !== 'not-started';

function isFree(step: CookStep, steps: CookStep[]): boolean {
  const waitsFor = step.after ?? [];
  return steps.filter(({ id }) => waitsFor.includes(id)).every((one) => !isOpen(one));
}

/** A timed step the cook can now say is over: its time is up, or its probe is there. */
function isOver(step: CookStep, steps: CookStep[], now: string): boolean {
  if (step.kind === 'action' || !isOpen(step) || !isShown(step)) return false;
  // A timer the app started before the cook could have is not over because the app says so.
  if (!isFree(step, steps)) return false;
  return step.kind === 'probe' ? step.reachedAt !== undefined : step.end <= now;
}

const handMinutes = ({ minutes }: CookStep): number => minutes?.planned ?? DEFAULT_ACTIVE_MINUTES;

function hands(meal: Meal) {
  let doing: { id: string; until: number } | undefined;
  return {
    /** The hand step that has just been finished, if any. */
    finished(minute: number): string[] {
      if (!doing || minute < doing.until) return [];
      const { id } = doing;
      doing = undefined;
      return [id];
    },
    /** Takes up the next step the app shows, if the hands are free. */
    takeUp({ steps }: CookState, minute: number): void {
      if (doing) return;
      const next = steps.find(
        (step) => step.kind === 'action' && isOpen(step) && isShown(step) && isFree(step, steps),
      );
      if (next) doing = { id: next.id, until: minute + Math.ceil(handMinutes(next) * meal.pace) };
    },
  };
}

async function markAll(cook: Started, ids: string[], state: CookState): Promise<CookState> {
  let latest = state;
  for (const id of ids) {
    const path = `/cooks/${cook.id}/steps/${encodeURIComponent(id)}`;
    const marked = await cook.ask<CookState>('POST', path, { mark: 'done' });
    if (marked.status === 200) latest = marked.body;
  }
  return latest;
}

/** Cooks one meal from start to finish, a minute at a time, and says what happened. */
export async function cookThrough(meal: Meal): Promise<Transcript> {
  const cook = await startMeal(meal);
  const home = pretendHouse(meal);
  const pair = hands(meal);
  const first = await cook.state();
  const moments: Moment[] = [];
  // A device sounds each alert once. One that moves to another time is a new alert to it.
  const heard = new Set<string>();
  let before = first;
  for (let minute = 1; minute <= meal.eatAfterMinutes + GIVE_UP_AFTER; minute += 1) {
    await home.report(before, minute);
    await passSeconds(cook.id, MINUTE_SECONDS);
    const seen = await cook.state();
    const sounded = seen.alerts.filter(({ id, due }) => due <= seen.now && !heard.has(id));
    for (const { id } of sounded) heard.add(id);
    const over = seen.steps
      .filter((step) => isOver(step, seen.steps, seen.now))
      .map(({ id }) => id);
    const marked = [...over, ...pair.finished(minute)];
    const state = await markAll(cook, marked, seen);
    pair.takeUp(state, minute);
    moments.push({ minute, state, sounded, marked });
    before = state;
    if (!state.steps.some(isOpen)) break;
  }
  const finish = await cook.ask('POST', `/cooks/${cook.id}/finish`);
  return {
    ...{ meal, recipes: recipesOf(meal), first, moments, crossed: home.crossed },
    finishStatus: finish.status,
  };
}
