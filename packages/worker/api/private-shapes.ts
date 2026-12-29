/**
 * What requests about private data may contain. The documents inside are checked by core's
 * validators, which say what is wrong in words a person can act on.
 */
import * as z from 'zod';
import { mark, newCook } from './shapes.ts';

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
