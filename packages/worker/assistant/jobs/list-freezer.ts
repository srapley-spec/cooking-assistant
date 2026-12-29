/** Reads what somebody said, typed or photographed at the freezer into a list for them to check. */
import { FREEZER_KINDS, type Problem, type ReadFrozenThing } from '@cooking-assistant/core';
import * as z from 'zod';
import { ApiError } from '../../api/api-error.ts';
import { frozenThing } from '../../api/freezer-shapes.ts';
import limits from '../../config/limits.json';
import { askModel } from '../ask.ts';
import type { Job } from '../job.ts';

/** The person has already said which drawer it is. */
const readThing = frozenThing.omit({ place: true }).extend({ check: z.string().nullable() });
const answerShape = z.object({ things: z.array(readThing).max(limits.freezer.maxThings) });

/** Nothing can have been frozen tomorrow, so a day still to come was misread. */
const daysToCome = (things: readonly ReadFrozenThing[], today: string): Problem[] =>
  things.flatMap(({ frozen }, index) =>
    frozen && frozen.to > today
      ? [{ path: `things/${index}/frozen/to`, message: `is after today, ${today}` }]
      : [],
  );

export const listFreezer: Job<unknown> = async ({ env, model, text, images = [] }) => {
  if (!text && images.length === 0) {
    throw new ApiError('invalid', 'Say what is there, or give a photo.');
  }
  const today = new Date().toISOString().slice(0, 10);
  const frozen = await askModel(env, model, {
    job: 'list-freezer',
    text,
    images,
    facts: {
      today,
      kinds: Object.entries(FREEZER_KINDS).map(([id, { label }]) => ({ id, label })),
    },
    shape: answerShape,
    judge({ things }) {
      const errors = daysToCome(things, today);
      return errors.length > 0 ? { ok: false, errors } : { ok: true, value: things };
    },
  });
  return { frozen };
};
