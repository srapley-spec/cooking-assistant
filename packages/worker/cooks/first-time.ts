/** Ending a cook says that what was cooked in it has been cooked. */
import { setCooked } from '../data/untested.ts';
import type { Env } from '../env.ts';
import type { CookHistory } from '../live/record.ts';
import { cookedHere } from './meal.ts';
import { recipesTo } from './step-path.ts';

/** What was done beforehand carries its own mark, and counts as much as the rest. */
const doneSteps = ({ prep, steps, marks }: CookHistory): string[] =>
  [...prep, ...steps.map(({ id, recipeId }) => ({ id, recipeId, marked: marks[id] }))]
    .filter(({ recipeId, marked }) => recipeId !== null && marked?.mark === 'done')
    .map(({ id }) => id);

/** The cook has ended whatever happens here, and anybody can still mark a recipe themselves. */
export async function tryToMarkWhatWasCooked(env: Env, cook: string): Promise<void> {
  try {
    const { history } = await cookedHere(env, cook);
    await setCooked(env, doneSteps(history).flatMap(recipesTo), true);
  } catch (thrown) {
    console.warn(
      'What was cooked could not be marked as cooked',
      thrown instanceof Error ? thrown.name : 'unknown',
    );
  }
}
