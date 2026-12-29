import * as z from 'zod';
import { text } from './shapes.ts';

/** A recipe or menu. Core checks what is in it; this only makes sure there is something to check. */
export const document = z.looseObject({ id: z.string().min(1) });

const names = z.array(text).max(50);

/** One entry, not the list: a screen's copy of the list may be old. */
export const declaration = z
  .object({
    list: z.enum(['contains', 'diet', 'checkedFree']),
    entry: text,
    on: z.boolean(),
    seen: z.array(z.string()).optional(),
    foods: z.array(z.string()).optional(),
  })
  .refine(({ list, on, seen }) => list !== 'checkedFree' || !on || seen, {
    path: ['seen'],
    error: 'has to say what was checked',
  });

/** The recipes that had been marked as cooked together, when that is taken back. */
export const notCooked = z.object({ recipes: z.array(z.string().min(1)).max(50).default([]) });

/** Every name a recipe is to be filed under. What is left out is taken off. */
export const filing = z.object({ typeOfMeal: names, timeOfYear: names });
