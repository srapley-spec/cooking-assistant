/** What the assistant is told there is to eat at home, for any job that says what to cook with. */
import {
  cupboardList,
  type CupboardList,
  type FrozenThing,
  type StoredFrozenThing,
} from '@cooking-assistant/core';
import { copiedCupboard } from '../data/cupboard.ts';
import type { Env } from '../env.ts';
import { today } from '../meals/ahead.ts';
import { freezerContents } from '../meals/frozen.ts';
import type { Eating } from './eating.ts';

/** Something in the freezer, without where the household keeps it or which meal it is kept for. */
export interface FrozenAtHome extends Pick<
  FrozenThing,
  'name' | 'amount' | 'kind' | 'frozen' | 'bestBefore' | 'unsure'
> {
  /** How much of it meals still to come are keeping, and for which days. */
  keptFor?: { date: string; quantity: number | null; unit: string | null }[];
}

export interface FoodAtHome {
  cupboard?: CupboardList;
  freezer?: FrozenAtHome[];
}

/** A place and a meal's name are words somebody wrote, so they stay here. */
const frozenAtHome = (thing: StoredFrozenThing): FrozenAtHome => {
  const { name, amount, kind, frozen, bestBefore, unsure, keptFor = [] } = thing;
  const kept = keptFor.map(({ date, quantity, unit }) => ({ date, quantity, unit }));
  return {
    ...{ name, amount, kind, frozen, bestBefore, unsure },
    ...(kept.length > 0 && { keptFor: kept }),
  };
};

/** Nothing at all with an empty freezer, which is how one that nobody has listed looks. */
async function freezerAtHome(env: Env): Promise<Pick<FoodAtHome, 'freezer'>> {
  const { things } = await freezerContents(env);
  return things.length > 0 ? { freezer: things.map(frozenAtHome) } : {};
}

/** Nothing at all with no list, so that the model can tell it from an empty cupboard. */
async function cupboardAtHome(env: Env, eating?: Eating): Promise<Pick<FoodAtHome, 'cupboard'>> {
  const cupboard = await copiedCupboard(env);
  if (!cupboard) return {};
  const { household, coming } = eating ?? {};
  const meals = household ? [{ household, coming }] : [];
  return { cupboard: cupboardList(cupboard, { today: today(), meals }) };
}

/** The cupboard and the freezer: every job that is told of one is told of the other. */
export async function foodAtHome(env: Env, eating?: Eating): Promise<FoodAtHome> {
  const [cupboard, freezer] = await Promise.all([cupboardAtHome(env, eating), freezerAtHome(env)]);
  return { ...cupboard, ...freezer };
}
