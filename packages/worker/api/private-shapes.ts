/**
 * What requests about private data may contain. The documents inside are checked by core's
 * validators, which say what is wrong in words a person can act on.
 */
import * as z from 'zod';
import limits from '../config/limits.json';
import { mark, newCook, text } from './shapes.ts';

const document = z.record(z.string(), z.unknown());
const revision = z.number().int().nonnegative();

export const saveHousehold = z.object({ revision, household: document });
export const saveKitchen = z.object({ revision, kitchen: document });
export const newPlan = z.object({ plan: document });
export const savePlan = z.object({ revision, plan: document });
export const saveComing = z.object({ revision, coming: document });
export const markPrep = mark.pick({ mark: true, by: true });
export const startPrep = newCook.pick({ mode: true });
export const setHave = z.object({ have: z.boolean() });

const plans = z.array(text).min(1).max(limits.maxMealsShopped);
export const whichMeals = z.union([
  z.object({ plan: text }),
  z.object({ from: z.iso.date(), to: z.iso.date().optional() }),
]);
/** What a person says they have read the packet for. */
const checked = z.array(text).max(limits.maxShoppingLines).optional();
export const markShopping = z.object({
  plans,
  mark: z.enum(['have', 'undo-have', 'undo-sent', 'use-spare', 'use-cupboard', 'not-in-cupboard']),
  checked,
});
export const useFrozenFor = z.object({
  plans,
  thing: text,
  checked,
});
const planLine = z.object({ plan: text, line: text });
const linesOf = <Line extends z.ZodType>(line: Line) =>
  z.object({ lines: z.array(line).min(1).max(limits.maxShoppingLines) });
export const sentShopping = linesOf(
  planLine.extend({ quantity: z.number().nonnegative().nullable() }),
);
export const boughtShopping = linesOf(planLine);
