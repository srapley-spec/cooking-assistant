import * as z from 'zod';
import { text } from './shapes.ts';

/** A recipe or menu. Core checks what is in it; this only makes sure there is something to check. */
export const document = z.looseObject({ id: z.string().min(1) });

const names = z.array(text).max(50);

/** The whole of each list that changes. One that is left out stays as it is. */
export const declared = z
  .object({ contains: names.exactOptional(), diet: names.exactOptional() })
  .refine(({ contains, diet }) => contains ?? diet, 'says nothing');

/** Every name a recipe is to be filed under. What is left out is taken off. */
export const filing = z.object({ typeOfMeal: names, timeOfYear: names });
