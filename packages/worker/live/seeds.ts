import type { CookMode, LiveStep } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import example from '../data/example-cook.json';
import type { CookSeed } from './record.ts';
import { later, MINUTE } from './time.ts';

type Timed<T> = Omit<T, 'start' | 'end'> & { start: number; end: number };

const EXAMPLES: Record<string, { courses: { name: string; serveAt: number }[]; steps: unknown }> = {
  example,
};

/**
 * What a new cook starts from. Only the invented examples exist until plans are stored
 * (docs/stories/slice-1.md item 12); their clock starts when the cook does.
 */
export function seedFor(plan: string, mode: CookMode, now: string): CookSeed {
  const found = Object.hasOwn(EXAMPLES, plan) ? EXAMPLES[plan] : undefined;
  if (!found) throw new ApiError('not-found', 'There is no such plan.');
  const at = (minutes: number) => later(now, minutes * MINUTE);
  return {
    id: `${plan}-${crypto.randomUUID()}`,
    mode,
    courses: found.courses.map(({ name, serveAt }) => ({ name, serveAt: at(serveAt) })),
    steps: (found.steps as Timed<LiveStep>[]).map((step) => ({
      ...step,
      start: at(step.start),
      end: at(step.end),
    })),
  };
}
