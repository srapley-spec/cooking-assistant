import type { Env } from '../env.ts';

/** By recipe id. One that was never marked is not in it. */
export type CookedMarks = ReadonlyMap<string, boolean>;

export async function cookedMarks(env: Env): Promise<CookedMarks> {
  const { results } = await env.DB.prepare('SELECT recipe, is_cooked FROM cooked').all<{
    recipe: string;
    is_cooked: number;
  }>();
  return new Map(results.map((row) => [row.recipe, row.is_cooked === 1]));
}

type WhenMarked = 'REPLACE' | 'IGNORE';

async function write(env: Env, marks: CookedMarks, whenMarked: WhenMarked): Promise<void> {
  if (marks.size === 0) return;
  const insert = `INSERT OR ${whenMarked} INTO cooked (recipe, is_cooked) VALUES (?, ?)`;
  await env.DB.batch(
    [...marks].map(([recipe, isCooked]) => env.DB.prepare(insert).bind(recipe, isCooked ? 1 : 0)),
  );
}

export const markAll = (env: Env, marks: CookedMarks): Promise<void> =>
  write(env, marks, 'REPLACE');

/** Only those never marked. Somebody may have marked one while it was being saved. */
export const markThoseWithout = (env: Env, marks: CookedMarks): Promise<void> =>
  write(env, marks, 'IGNORE');
