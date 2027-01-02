/** What requests about the cupboard may contain. */
import * as z from 'zod';
import limits from '../config/limits.json';
import { text } from './shapes.ts';

const { maxNameLength, maxOtherNames, maxCount } = limits.cupboard;
const short = text.max(maxNameLength);

/** A year, a month or a day, and a real one. */
const partOfDate = z
  .string()
  .regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, 'Not a year, a month or a day')
  .refine(
    (date) => z.iso.date().safeParse(`${date}-01-01`.slice(0, 'YYYY-MM-DD'.length)).success,
    'There is no such day',
  );

/** As in `schemas/cupboard.schema.json`. */
const cupboardItem = z.object({
  name: short,
  alsoCalled: z
    .array(short)
    .min(1)
    .max(maxOtherNames)
    .refine((names) => new Set(names).size === names.length, 'The same name twice')
    .optional(),
  kind: short,
  brand: short.optional(),
  pack: short.optional(),
  count: z.number().int().positive().max(maxCount).optional(),
  dateOnLid: partOfDate.optional(),
  seenOn: z.iso.date().optional(),
  unconfirmed: text.optional(),
  note: text.optional(),
});

export const addToCupboard = z.object({ id: z.uuid(), thing: cupboardItem });
export const changeInCupboard = z.object({
  revision: z.number().int().nonnegative(),
  thing: cupboardItem,
});
export const leaveCupboard = z.object({ gone: z.enum(['used-up', 'removed']).nullable() });
