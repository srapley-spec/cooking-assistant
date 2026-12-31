/** What a cook has been through, for the plot while it runs and for its lasting record. */
import { CONTRACT_VERSION, type ProbeCurves } from '@cooking-assistant/core';
import { probeCurves } from './probes.ts';
import { lastingPart, type CookHistory } from './record.ts';
import type { RunningCook } from './running.ts';
import type { Stores } from './state.ts';

export const curvesOf = (cook: RunningCook, { readings }: Stores, now: string): ProbeCurves => ({
  v: CONTRACT_VERSION,
  curves: probeCurves(cook, readings, now),
});

export const cookHistory = (cook: RunningCook, stores: Stores, now: string): CookHistory => ({
  ...lastingPart(cook),
  probes: probeCurves(cook, stores.readings, now),
  announcements: stores.log.all(),
});
