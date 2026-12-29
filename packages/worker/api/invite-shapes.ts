import * as z from 'zod';
import { freshProof } from './passkey-shapes.ts';
import { person, text } from './shapes.ts';

export const newInvite = freshProof.extend({ person, kind: z.enum(['link', 'number']) });
export const acceptInvite = z.object({
  /** People type a number with spaces in it. */
  secret: z
    .string()
    .max(200)
    .transform((typed) => typed.replaceAll(/\s/g, ''))
    .pipe(z.string().min(1)),
  name: text,
});
