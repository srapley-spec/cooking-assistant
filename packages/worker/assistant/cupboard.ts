/** What the assistant is told is in the cupboard at home, for any job that says what to cook with. */
import { cupboardList, type CupboardList } from '@cooking-assistant/core';
import { copiedCupboard } from '../data/cupboard.ts';
import type { Env } from '../env.ts';
import { today } from '../meals/ahead.ts';
import type { Eating } from './eating.ts';

/** Nothing at all with no list, so that the model can tell it from an empty cupboard. */
export async function cupboardAtHome(
  env: Env,
  eating?: Eating,
): Promise<{ cupboard?: CupboardList }> {
  const cupboard = await copiedCupboard(env);
  if (!cupboard) return {};
  const { household, coming } = eating ?? {};
  const meals = household ? [{ household, coming }] : [];
  return { cupboard: cupboardList(cupboard, { today: today(), meals }) };
}
