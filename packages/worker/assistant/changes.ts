/** Changes to recipes in a model's answer: their shape, and checking them all. */
import { under } from '@cooking-assistant/core';
import * as z from 'zod';
import config from '../config/assistant.json';
import limits from '../config/limits.json';
import type { Judgement } from '../proposals/judge.ts';
import type { Change, ValueChange } from '../proposals/types.ts';
import type { NewProposal } from '../store/proposals.ts';
import type { Judged } from './ask.ts';

const words = z.string().trim().min(1).max(limits.maxTextLength);

export const valueChange = z.object({
  recipe: words,
  path: words,
  value: z.unknown().refine((value) => value !== undefined, 'is missing'),
  reason: words,
});
export const valueChanges = z.array(valueChange).max(config.maxProposals);

/** All of them, or everything that is wrong with any of them. */
export function judgeChanges(
  changes: z.infer<typeof valueChanges>,
  judge: (change: ValueChange) => Judgement,
  toChange: (change: ValueChange) => Change,
  isExample: boolean,
): Judged<NewProposal[]> {
  const judged = changes.map(({ reason, ...change }) => ({
    reason,
    change,
    result: judge(change),
  }));
  const errors = judged.flatMap(({ result }, index) =>
    result.ok ? [] : under(`changes/${index}`, result.errors),
  );
  if (errors.length > 0) return { ok: false, errors };
  const value = judged.flatMap(({ reason, change, result }) =>
    result.ok
      ? [
          {
            ...{ change: toChange(change), was: result.was, shown: result.shown },
            ...{ reason, from: 'app' as const, isExample },
          },
        ]
      : [],
  );
  return { ok: true, value };
}
