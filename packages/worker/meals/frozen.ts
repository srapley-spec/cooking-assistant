/** What is in the freezer, and what meals still to come are keeping of it. */
import {
  frozenFor,
  type FreezerContents,
  type FrozenOffer,
  type KeptFrozen,
  type SavedPlan,
  type ShoppingLine,
} from '@cooking-assistant/core';
import { nameOf } from '../cooks/meal.ts';
import { copiedLibrary } from '../data/library.ts';
import type { Env } from '../env.ts';
import { listKept } from '../store/freezer-kept.ts';
import { listFrozen } from '../store/freezer.ts';
import { listPlans } from '../store/plans.ts';
import { isAhead } from './ahead.ts';
import { whoEats } from './eating.ts';

/** What is kept for meals still to come. One that is over needs it no more. */
export async function keptAhead(env: Env) {
  const [kept, plans] = await Promise.all([listKept(env), listPlans(env)]);
  const ahead = new Map(
    plans.filter(({ plan }) => isAhead(plan)).map(({ plan }) => [plan.id, plan]),
  );
  return kept.flatMap((one) => {
    const plan = ahead.get(one.plan);
    return plan ? [{ kept: one, plan }] : [];
  });
}

/** Finds what is in the freezer for any line of these meals' shopping. */
export async function offersFromFreezer(
  env: Env,
  saved: readonly SavedPlan[],
): Promise<(line: ShoppingLine, plans: readonly string[]) => FrozenOffer | null> {
  const [things, ahead, eating] = await Promise.all([
    listFrozen(env),
    keptAhead(env),
    whoEats(env, saved),
  ]);
  const known = {
    kept: ahead.map(({ kept }): KeptFrozen => kept),
    today: new Date().toISOString().slice(0, 'YYYY-MM-DD'.length),
  };
  return (line, plans) => frozenFor(line, things, { ...known, meals: eating(plans) });
}

/** What is in the freezer, and which meals are keeping some of it. */
export async function freezerContents(env: Env): Promise<FreezerContents> {
  const [things, ahead] = await Promise.all([listFrozen(env), keptAhead(env)]);
  if (ahead.length === 0) return { things };
  const { menus } = await copiedLibrary(env);
  const keptOf = (id: string) =>
    ahead
      .filter(({ kept }) => kept.thing === id)
      .map(({ kept: { quantity, unit }, plan }) => ({
        ...{ plan: plan.id, name: nameOf(plan, menus) ?? '', date: plan.date },
        ...{ quantity, unit },
      }));
  return { things: things.map((thing) => ({ ...thing, keptFor: keptOf(thing.id) })) };
}
