/** What the equipment at home really did, learned from every meal cooked in the app. */
import {
  awaitsStart,
  measuredFrom,
  planIngredients,
  type LiveStep,
  type Measured,
  type Plan,
  type StepProbe,
} from '@cooking-assistant/core';
import config from '../config/measured.json';
import { library, type Library } from '../data/library.ts';
import type { Env } from '../env.ts';
import type { CookHistory } from '../live/record.ts';
import { MINUTE, SECOND } from '../live/time.ts';
import { recipesForMeal } from '../proposals/judge.ts';
import { finishedAtHome } from '../store/published-cooks.ts';
import { cookedHere } from './meal.ts';

const GRAMS: Readonly<Record<string, number>> = config.gramsIn;

type Heaviest = NonNullable<Measured['heaviest']>;

const minutesBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / MINUTE);

/** By recipe: the heaviest thing in it at this meal, which says most about how long it takes. */
function heaviestIn(plan: Plan, { recipes }: Library): Map<string, Heaviest> {
  const worked = planIngredients(plan, recipesForMeal(plan, recipes));
  const heaviest = new Map<string, Heaviest>();
  if (!worked.ok) return heaviest;
  for (const { recipeId, item, quantity = 0, unit = '' } of worked.ingredients) {
    const kilograms = (quantity * (GRAMS[unit] ?? 0)) / 1000;
    if (kilograms > (heaviest.get(recipeId)?.kilograms ?? 0)) {
      heaviest.set(recipeId, { item, kilograms });
    }
  }
  return heaviest;
}

/** What a probe read in the food of a step, leaving out what it read in anything before that. */
const readingsIn = (step: Pick<LiveStep, 'start'>, probe: StepProbe, { probes }: CookHistory) =>
  probes
    .filter(({ number }) => number === probe.number)
    .flatMap(({ readings }) => readings)
    .filter(({ at }) => at >= measuredFrom(step, probe));

function probesIn(step: LiveStep, history: CookHistory, until: string): Measured['probes'] {
  return (step.probes ?? []).flatMap((probe) => {
    const read = readingsIn(step, probe, history).filter(({ at }) => at <= until);
    const [first, last] = [read[0], read.at(-1)];
    return first && last
      ? [{ place: probe.label, target: probe.target, from: first.value, to: last.value }]
      : [];
  });
}

type About = (recipe: string) => Pick<Measured, 'date' | 'recipe' | 'heaviest'>;

/** When a step was over, if that is known. A probe needs no tap, and is believed before one. */
function endOf({ id, reachedAt }: LiveStep, { marks }: CookHistory): string | undefined {
  const mark = marks[id];
  if (mark?.mark === 'skipped') return undefined;
  return reachedAt ?? mark?.at;
}

/** A step that has moved is written to the second, but a mark to the millisecond. */
const inSeconds = (time: string): number => Math.floor(Date.parse(time) / SECOND);

/**
 * A step begins when it was planned to, unless somebody marked one it waits for as done and that
 * is what let it begin. The probes cannot say: the middle of a joint stays cold long after it is in.
 */
const startOf = (
  { start, startedAt, after = [] }: LiveStep,
  { marks }: CookHistory,
): Measured['startedBy'] =>
  startedAt !== undefined ||
  after.some((id) => marks[id]?.mark === 'done' && inSeconds(marks[id].at) === inSeconds(start))
    ? 'person'
    : 'plan';

/**
 * Food that was hot as it went in had gone in before, so counting from then makes the oven look
 * much faster than it is. That happens when somebody marks the start late, and also when nobody
 * marks it: then a first reading that is hot is enough to doubt the start, however late it came.
 */
function mayHaveBegunEarlier(
  step: LiveStep,
  history: CookHistory,
  startedBy: Measured['startedBy'],
): boolean {
  const near = Date.parse(step.start) + config.nearMinutes * MINUTE;
  const read = (step.probes ?? [])
    .flatMap((probe) => readingsIn(step, probe, history))
    .sort((one, other) => Date.parse(one.at) - Date.parse(other.at));
  return read.some(
    ({ at, value }, index) =>
      value >= config.coldBelow &&
      (Date.parse(at) <= near || (startedBy === 'plan' && index === 0)),
  );
}

/** Cooking or heating in something set to a temperature. Keeping warm says nothing about speed. */
const isInHeat = ({ kind, setting }: LiveStep): boolean =>
  kind !== 'hold' && setting?.temperature !== undefined;

/** Only steps known to be over, each saying how its start and its end are known. */
export const measuredIn = (history: CookHistory, about: About): Measured[] =>
  history.steps.filter(isInHeat).flatMap((step) => {
    const { id, recipeId, equipment, setting = {}, start, text, reachedAt } = step;
    const planned = history.planned[id];
    const until = endOf(step, history);
    if (!recipeId || !equipment || !planned || !until) return [];
    // At the cook's own pace nobody knows when a step began unless somebody started it.
    if (awaitsStart(step, history.pace)) return [];
    const minutes = minutesBetween(start, until);
    const startedBy = startOf(step, history);
    if (minutes <= 0 || mayHaveBegunEarlier(step, history, startedBy)) return [];
    return [
      {
        ...{ equipment, setting, step: text, minutes },
        plannedMinutes: minutesBetween(planned.start, planned.end),
        startedBy,
        endedBy: reachedAt ? ('probe' as const) : ('person' as const),
        probes: probesIn(step, history, until),
        ...about(recipeId),
      },
    ];
  });

async function measuredAt(env: Env, cook: string, books: Library): Promise<Measured[]> {
  const { history, plan } = await cookedHere(env, cook);
  if (!plan) return [];
  const heaviest = heaviestIn(plan, books);
  return measuredIn(history, (id) => {
    const weighed = heaviest.get(id);
    return {
      ...{ date: plan.date, recipe: books.recipes[id]?.name ?? id },
      ...(weighed && { heaviest: weighed }),
    };
  });
}

/** A record that cannot be read is left out: a recipe can still be written without it. */
async function orNothing(measuring: Promise<Measured[]>): Promise<Measured[]> {
  try {
    return await measuring;
  } catch (thrown) {
    console.warn('A cook could not be measured', thrown instanceof Error ? thrown.name : 'unknown');
    return [];
  }
}

/** Worked out afresh from the last meals, so nothing has to be kept in step. Newest first. */
export async function measuredAtHome(env: Env): Promise<Measured[]> {
  const cooks = await finishedAtHome(env, config.meals);
  if (cooks.length === 0) return [];
  const books = await library(env);
  const all = await Promise.all(cooks.map((cook) => orNothing(measuredAt(env, cook, books))));
  const byPiece = Map.groupBy(all.flat(), ({ equipment }) => equipment);
  return [...byPiece.values()].flatMap((one) => one.slice(0, config.each));
}
