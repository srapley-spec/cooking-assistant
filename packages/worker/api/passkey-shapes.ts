import * as z from 'zod';
import { householdCode, text } from './shapes.ts';

const part = z.string().min(1);

/** What a browser answers with. The library checks what is in it; this checks it is there. */
const answer = <Response extends z.ZodType>(response: Response) =>
  z.object({
    id: part,
    rawId: part,
    type: z.literal('public-key'),
    clientExtensionResults: z.object({}).default({}),
    response,
  });

export const passkeySignIn = z.object({
  name: text,
  response: answer(z.object({ clientDataJSON: part, authenticatorData: part, signature: part })),
});
export const passkeyProof = z.object({ code: householdCode.optional() });
export const newPasskey = z.object({
  response: answer(z.object({ clientDataJSON: part, attestationObject: part })),
});
