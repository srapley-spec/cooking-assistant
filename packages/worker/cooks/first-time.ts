/** Ending a cook says that what was cooked in it has been cooked. */
import { library } from '../data/library.ts';
import { save } from '../data/save.ts';
import { nowCooked } from '../data/untested.ts';
import type { Env } from '../env.ts';
import { unwrap } from '../live/outcome.ts';
import type { CookHistory } from '../live/record.ts';
import { cookObject } from '../store/cooks.ts';

/** A step is named by the recipes it was reached through: dish/part/step. */
export const recipesOfSteps = (steps: readonly string[]): string[] => [
  ...new Set(steps.flatMap((id) => id.split('/').slice(0, -1))),
];

/** What was done beforehand carries its own mark, and counts as much as the rest. */
const doneSteps = ({ prep, steps, marks }: CookHistory): string[] =>
  [...prep, ...steps.map(({ id, recipeId }) => ({ id, recipeId, marked: marks[id] }))]
    .filter(({ recipeId, marked }) => recipeId !== null && marked?.mark === 'done')
    .map(({ id }) => id);

async function markWhatWasCooked(env: Env, cook: string, by: string): Promise<void> {
  const history = unwrap(await cookObject(env, cook).history());
  const ids = recipesOfSteps(doneSteps(history));
  const books = await library(env);
  if (nowCooked(books, ids).length === 0) return;
  // Only the recipes are named. That there was a meal, and who was at it, stays private.
  const names = ids.flatMap((id) => (books.recipes[id]?.untested ? [books.recipes[id].name] : []));
  await save(env, by, (now) => ({
    summary: `Cooked for the first time: ${names.join(', ')}`,
    files: nowCooked(now, ids),
  }));
}

/** The cook has ended whatever happens here, and anybody can still mark a recipe from its card. */
export async function tryToMarkWhatWasCooked(env: Env, cook: string, by: string): Promise<void> {
  try {
    await markWhatWasCooked(env, cook, by);
  } catch (thrown) {
    console.warn(
      'What was cooked could not be marked as cooked',
      thrown instanceof Error ? thrown.name : 'unknown',
    );
  }
}
