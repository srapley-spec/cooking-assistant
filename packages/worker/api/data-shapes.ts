import * as z from 'zod';

/** A recipe or menu. Core checks what is in it; this only makes sure there is something to check. */
export const document = z.looseObject({ id: z.string().min(1) });
