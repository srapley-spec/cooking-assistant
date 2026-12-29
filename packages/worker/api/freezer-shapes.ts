/** What requests about the freezer may contain. */
import { FREEZER_KINDS } from '@cooking-assistant/core';
import * as z from 'zod';
import limits from '../config/limits.json';
import { text } from './shapes.ts';

const { maxThings, maxNameLength } = limits.freezer;
const day = z.iso.date();
const short = text.max(maxNameLength);

const frozen = z
  .object({ from: day.nullable(), to: day })
  .refine(({ from, to }) => from === null || from <= to, 'It cannot end before it starts');

export const frozenThing = z.object({
  name: short,
  amount: z.object({ quantity: z.number().positive(), unit: short.optional() }).nullable(),
  place: short,
  kind: z
    .string()
    .refine((kind) => Object.hasOwn(FREEZER_KINDS, kind), 'Not a kind of food the app knows')
    .nullable(),
  frozen: frozen.nullable(),
  bestBefore: day.nullable(),
  unsure: z.boolean(),
});

export const addToFreezer = z.object({
  things: z
    .array(frozenThing.extend({ id: z.uuid() }))
    .min(1)
    .max(maxThings),
});
export const changeInFreezer = z.object({
  revision: z.number().int().positive(),
  thing: frozenThing,
});
export const leaveFreezer = z.object({
  gone: z.enum(['used', 'thrown-away', 'mistake']).nullable(),
});
