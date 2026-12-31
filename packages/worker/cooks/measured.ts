/** What the equipment at home really did, learned from every meal cooked in the app. */
import { planIngredients, type LiveStep, type Measured, type Plan } from '@cooking-assistant/core';
import config from '../config/measured.json';
import { library, type Library } from '../data/library.ts';
import type { Env } from '../env.ts';
import type { CookHistory } from '../live/record.ts';
import { MINUTE } from '../live/time.ts';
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

function probesIn(
  { id, probes = [] }: LiveStep,
  { steps, probes: curves }: CookHistory,
  until: string,
) {
  const start = steps.find((step) => step.id === id)?.start ?? until;
  return probes.flatMap(({ number, label, target }) => {
    const read = curves
      .filter((curve) => curve.number === number)
      .flatMap(({ readings }) => readings)
      .filter(({ at }) => at >= start && at <= until);
    const [first, last] = [read[0], read.at(-1)];
    return first && last ? [{ place: label, target, from: first.value, to: last.value }] : [];
  });
}

type About = (recipe: string) => Pick<Measured, 'date' | 'recipe' | 'heaviest'>;

/** When a step was over, if that is known. A probe is believed before a person's tap. */
function endOf({ id, reachedAt }: LiveStep, { marks }: CookHistory): string | undefined {
  const mark = marks[id];
  return mark?.mark === 'done' ? (reachedAt ?? mark.at) : undefined;
}

/** Cooking or heating in something set to a temperature. Keeping warm says nothing about speed. */
const isInHeat = ({ kind, setting }: LiveStep): boolean =>
  kind !== 'hold' && setting?.temperature !== undefined;

/** Only steps that were done, and nothing about them guessed. */
export const measuredIn = (history: CookHistory, about: About): Measured[] =>
  history.steps.filter(isInHeat).flatMap((step) => {
    const { id, recipeId, equipment, setting = {}, start, text, reachedAt } = step;
    const planned = history.planned[id];
    const until = endOf(step, history);
    if (!recipeId || !equipment || !planned || !until) return [];
    const minutes = minutesBetween(start, until);
    if (minutes <= 0) return [];
    return [
      {
        ...{ equipment, setting, step: text, minutes },
        plannedMinutes: minutesBetween(planned.start, planned.end),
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
