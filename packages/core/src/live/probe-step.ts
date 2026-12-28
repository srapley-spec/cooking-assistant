/** What the readings say about one step that ends when its probes reach target. */
import { forecast, type Reading } from '../probes/forecast.ts';
import { MINUTE, toMs } from '../time.ts';
import type { LiveStep } from './types.ts';

/** What a probe has read since a time, oldest first. */
export type ProbeReadings = (probe: number, since: string) => readonly Reading[];

export interface Outlook {
  /** When the step is expected to end, or null when the readings do not say. */
  end: number | null;
  /** When its probes will count as quiet if nothing more is heard. Null once they have. */
  quietAt: number | null;
}

/** The first probe to finish ends a step, or the last if it needs them all. */
function expectedEnd({ allProbes }: LiveStep, etas: readonly (number | null)[]): number | null {
  const known = etas.filter((eta) => eta !== null);
  if (known.length === 0 || (allProbes && known.length < etas.length)) return null;
  return allProbes ? Math.max(...known) : Math.min(...known);
}

/**
 * A reading below target is proof that the step had not finished then. While its probes are heard
 * it cannot end before now, however late it is; once they go quiet, not before the last proof.
 */
export function outlook(
  step: LiveStep,
  readings: ProbeReadings,
  { now, quietAfterMinutes }: { now: number; quietAfterMinutes: number },
): Outlook {
  const probes = (step.probes ?? []).map(({ number, target }) => {
    const read = readings(number, step.start);
    const last = read.at(-1);
    const eta = forecast(read, target)?.eta;
    return {
      eta: eta === undefined ? null : toMs(eta),
      proof: last && last.value < target ? toMs(last.at) : -Infinity,
    };
  });
  const proof = Math.max(-Infinity, ...probes.map((probe) => probe.proof));
  if (proof === -Infinity) return { end: null, quietAt: null };
  const etas = probes.map(({ eta }) => eta);
  const expected = Math.max(expectedEnd(step, etas) ?? toMs(step.end), proof);
  const quietAt = proof + quietAfterMinutes * MINUTE;
  if (quietAt <= now) return { end: expected, quietAt: null };
  return { end: expected > now ? expected : now + MINUTE, quietAt };
}
