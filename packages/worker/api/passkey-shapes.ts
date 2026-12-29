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

const signInAnswer = answer(
  z.object({ clientDataJSON: part, authenticatorData: part, signature: part }),
);

export const passkeySignIn = z.object({ name: text, response: signInAnswer });
/** Shows that the person is there. Neither is needed just after signing in. */
export const freshProof = z.object({
  code: householdCode.optional(),
  proof: signInAnswer.optional(),
});
export const newPasskey = z.object({
  response: answer(z.object({ clientDataJSON: part, attestationObject: part })),
});
