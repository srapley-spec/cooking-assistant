/**
 * A pretend cook with one pair of hands. They do what the app shows, in the order it shows it,
 * one step at a time, and say so when each is done. They take a food out when its timer ends or
 * its probe says it is ready. They never do a step before the ones it waits for.
 */
import type { CookState, CookStep, Recipe } from '@cooking-assistant/core';
import { passSeconds } from '../clock.ts';
import { pretendHouse } from './house.ts';
import { startMeal, type Started } from './kitchen.ts';
import { recipesOf, type Meal } from './meals.ts';
import { isOwnPace, type Moment, type Transcript } from './transcript.ts';

/** How long after the meal was to be eaten the simulation gives up, in minutes. */
const GIVE_UP_AFTER = 120;
const MINUTE_SECONDS = 60;
const DEFAULT_ACTIVE_MINUTES = 5;
const OK = 200;

const isOpen = ({ status }: CookStep) => status !== 'done' && status !== 'skipped';
const isTimer = ({ kind }: CookStep) => kind !== 'action';

function isFree(step: CookStep, steps: CookStep[]): boolean {
  const waitsFor = step.after ?? [];
  return steps.filter(({ id }) => waitsFor.includes(id)).every((one) => !isOpen(one));
}

/** When somebody pressed Start on it. Read loosely: an older Worker has no such thing. */
const startedAt = (step: CookStep) => (step as { startedAt?: string }).startedAt;

/**
 * Whether the cook can see that a timer has begun. By the clock the app begins it, and shows it
 * from then. At the cook's own pace it has begun when the cook pressed Start.
 */
const hasBegun = (step: CookStep, state: CookState): boolean =>
  isOwnPace(state) ? startedAt(step) !== undefined : step.status !== 'not-started';

/** A timed step the cook can now say is over: its time is up, or its probe is there. */
function isOver(step: CookStep, state: CookState): boolean {
  if (!isTimer(step) || !isOpen(step) || !hasBegun(step, state)) return false;
  // A timer the app started before the cook could have is not over because the app says so.
  if (!isFree(step, state.steps)) return false;
  return step.kind === 'probe' ? step.reachedAt !== undefined : step.end <= state.now;
}

/** The steps the cook could turn to now, in the order the app shows them. */
const ready = (state: CookState): CookStep[] =>
  state.steps.filter(
    (step) =>
      isOpen(step) &&
      isFree(step, state.steps) &&
      (isOwnPace(state) || step.status !== 'not-started'),
  );

const handMinutes = ({ minutes }: CookStep): number => minutes?.planned ?? DEFAULT_ACTIVE_MINUTES;

/** The skipped step the app says has to be done after all, if it says so. */
function toSear(state: CookState): CookStep | undefined {
  const [id] = state.problems.find(({ kind }) => kind === 'not-seared')?.stepIds ?? [];
  return state.steps.find((step) => step.id === id);
}

function hands(meal: Meal) {
  let doing: { id: string; until: number } | undefined;
  const skipped = new Set<string>();
  return {
    isBusy: () => doing !== undefined,
    /** The hand step that has just been finished, if any. */
    finished(minute: number): string[] {
      if (!doing || minute < doing.until) return [];
      const { id } = doing;
      doing = undefined;
      return [id];
    },
    /**
     * Takes up the next step done by hand that the app shows, if the hands are free: first a
     * skipped one the app says is needed. Gives back a step this cook skips instead, once.
     */
    takeUp(state: CookState, minute: number): string[] {
      if (doing) return [];
      const next = toSear(state) ?? ready(state).find((step) => !isTimer(step));
      if (!next) return [];
      if (meal.skips?.includes(next.id) && !skipped.has(next.id)) {
        skipped.add(next.id);
        return [next.id];
      }
      doing = { id: next.id, until: minute + Math.ceil(handMinutes(next) * meal.pace) };
      return [];
    },
  };
}

/**
 * At the cook's own pace, presses Start on each timer the cook has come to: every one that is
 * ready and listed before the next step done by hand. Pressing takes no time.
 */
async function pressStart(cook: Started, state: CookState): Promise<CookState> {
  // A cook told to sear something after all does that before starting anything else.
  if (!isOwnPace(state) || toSear(state)) return state;
  const open = ready(state);
  const nextByHand = open.findIndex((step) => !isTimer(step));
  const reached = nextByHand < 0 ? open : open.slice(0, nextByHand);
  let latest = state;
  for (const { id } of reached.filter((step) => !hasBegun(step, state))) {
    const path = `/cooks/${cook.id}/steps/${encodeURIComponent(id)}/start`;
    const started = await cook.ask<CookState>('POST', path, { start: true });
    if (started.status === OK) latest = started.body;
  }
  return latest;
}

async function markAll(
  cook: Started,
  ids: string[],
  state: CookState,
  mark: 'done' | 'skipped' = 'done',
): Promise<CookState> {
  let latest = state;
  for (const id of ids) {
    const path = `/cooks/${cook.id}/steps/${encodeURIComponent(id)}`;
    const marked = await cook.ask<CookState>('POST', path, { mark });
    if (marked.status === OK) latest = marked.body;
  }
  return latest;
}

/** Adds the cook's own timer in the minute they mean to, and says which step it became. */
async function addTimer(cook: Started, meal: Meal, minute: number, state: CookState) {
  const { atMinute, ...timer } = meal.addsTimer ?? { atMinute: -1 };
  if (minute !== atMinute) return { state, added: undefined };
  const answer = await cook.ask<CookState>('POST', `/cooks/${cook.id}/timers`, timer);
  if (answer.status !== OK) return { state, added: undefined };
  const had = new Set(state.steps.map(({ id }) => id));
  const made = answer.body.steps.find(({ id }) => !had.has(id));
  return { state: answer.body, added: made && { id: made.id, minute } };
}

/**
 * Cooks one meal from start to finish, a minute at a time, and says what happened. `made` is for
 * a meal of recipes that are not among the invented ones, such as one an assistant has written.
 */
export async function cookThrough(meal: Meal, made?: Recipe[]): Promise<Transcript> {
  const cook = await startMeal(meal, made);
  const home = pretendHouse(meal);
  const pair = hands(meal);
  const first = await cook.state();
  const moments: Moment[] = [];
  // A device sounds each alert once. One that moves to another time is a new alert to it.
  const heard = new Set<string>();
  let before = first;
  let added: Transcript['added'];
  for (let minute = 1; minute <= meal.eatAfterMinutes + GIVE_UP_AFTER; minute += 1) {
    await home.report(before, minute);
    await passSeconds(cook.id, MINUTE_SECONDS);
    const seen = await cook.state();
    const sounded = seen.alerts.filter(({ id, due }) => due <= seen.now && !heard.has(id));
    for (const { id } of sounded) heard.add(id);
    const over = seen.steps.filter((step) => isOver(step, seen)).map(({ id }) => id);
    const marked = [...over, ...pair.finished(minute)];
    const afterMarks = await markAll(cook, marked, seen);
    const timed = await addTimer(cook, meal, minute, afterMarks);
    added ??= timed.added;
    const begun = pair.isBusy() ? timed.state : await pressStart(cook, timed.state);
    const skipped = pair.takeUp(begun, minute);
    const state = await markAll(cook, skipped, begun, 'skipped');
    moments.push({ minute, state, sounded, marked, skipped });
    before = state;
    if (!state.steps.some(isOpen)) break;
  }
  const finish = await cook.ask('POST', `/cooks/${cook.id}/finish`);
  return {
    ...{ meal, recipes: made ?? recipesOf(meal), first, moments, crossed: home.crossed, added },
    finishStatus: finish.status,
  };
}
