import { attentionAt, isWaitingForProbe } from './step-status.ts';
import type { LiveStep, ProbeState } from './types.ts';

export interface ExpectedEnd {
  at: string;
  /** `forecast` moves as readings arrive; `plan` is only what the recipe guessed. */
  basis: 'clock' | 'forecast' | 'plan';
}

/** When a step will need someone, by the best evidence there is. */
export function expectedEnd(step: LiveStep, probes: ProbeState[]): ExpectedEnd {
  if (!isWaitingForProbe(step)) return { at: attentionAt(step), basis: 'clock' };
  const wanted = step.probes ?? [];
  const etas = wanted
    .map(({ number }) => probes.find((probe) => probe.number === number && !probe.stale))
    .flatMap((probe) => (probe?.forecast ? [probe.forecast.eta] : []))
    .sort((a, b) => Date.parse(a) - Date.parse(b));
  // Waiting for every probe means waiting for the last, which is unknown until all have a forecast.
  const eta = step.allProbes ? (etas.length === wanted.length ? etas.at(-1) : undefined) : etas[0];
  return eta ? { at: eta, basis: 'forecast' } : { at: step.end, basis: 'plan' };
}
