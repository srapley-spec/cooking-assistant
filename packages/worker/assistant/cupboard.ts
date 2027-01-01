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

/** Hides what must not come back in a recipe, which is public. */
type Hide = (text: string) => string;
const asWritten: Hide = (text) => text;

/** A place and a meal's name are words somebody wrote, so they stay here. */
const frozenAtHome = (thing: StoredFrozenThing, hide: Hide): FrozenAtHome => {
  const { amount, kind, frozen, bestBefore, unsure, keptFor = [] } = thing;
  const name = hide(thing.name);
  const kept = keptFor.map(({ date, quantity, unit }) => ({ date, quantity, unit }));
  return {
    ...{ name, amount, kind, frozen, bestBefore, unsure },
    ...(kept.length > 0 && { keptFor: kept }),
  };
};

/** Nothing at all with an empty freezer, which is how one that nobody has listed looks. */
async function freezerAtHome(env: Env, hide: Hide): Promise<Pick<FoodAtHome, 'freezer'>> {
  const { things } = await freezerContents(env);
  return things.length > 0 ? { freezer: things.map((thing) => frozenAtHome(thing, hide)) } : {};
}

/** Nothing at all with no list, so that the model can tell it from an empty cupboard. */
async function cupboardAtHome(env: Env, eating?: Eating): Promise<Pick<FoodAtHome, 'cupboard'>> {
  const cupboard = await copiedCupboard(env);
  if (!cupboard) return {};
  const { household, coming } = eating ?? {};
  const meals = household ? [{ household, coming }] : [];
  return { cupboard: cupboardList(cupboard, { today: today(), meals }) };
}

/**
 * The cupboard and the freezer: every job that is told of one is told of the other. A job that
 * hides people's names gives its `hide`, because a frozen thing is named in somebody's own words.
 */
export async function foodAtHome(env: Env, eating?: Eating, hide = asWritten): Promise<FoodAtHome> {
  const [cupboard, freezer] = await Promise.all([
    cupboardAtHome(env, eating),
    freezerAtHome(env, hide),
  ]);
  return { ...cupboard, ...freezer };
}
