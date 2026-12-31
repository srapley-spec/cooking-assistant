/** Which food has a probe, where the plan or a person has it in several things in turn. */
import {
  isStillMeasured,
  measuredFrom,
  takenAt,
  type LiveStep,
  type Marks,
  type StepProbe,
} from '@cooking-assistant/core';
import { isAfter } from './time.ts';

export interface Use {
  step: LiveStep;
  probe: StepProbe;
  /** When this step took the probe, and when what it reads began to count. */
  taken: string;
  from: string;
}

/** Every step each probe is used in, in time order. A skipped step never used its probe. */
export function usesByProbe(steps: readonly LiveStep[], marks: Marks): Map<number, Use[]> {
  const uses = steps
    .filter(({ id }) => marks[id]?.mark !== 'skipped')
    .flatMap((step) =>
      (step.probes ?? []).map((probe) => ({
        ...{ step, probe },
        taken: takenAt(step, probe),
        from: measuredFrom(step, probe),
      })),
    )
    .sort((a, b) => Date.parse(a.taken) - Date.parse(b.taken));
  return Map.groupBy(uses, ({ probe }) => probe.number);
}

/** A person put the probe in while this was cooking, so there is no doubt where it is. */
const wasPutIn = ({ step, probe }: Use) =>
  probe.since !== undefined && !isAfter(step.start, probe.since);

/**
 * The one that has the probe, of those that have begun. A step begins by the clock, so the probe is
 * still in the food before it until that is ready or somebody has marked it.
 */
export function holderOf(begun: readonly Use[], marks: Marks): Use | undefined {
  const last = begun.at(-1);
  if (!last || wasPutIn(last)) return last;
  return begun.find(({ step }) => isStillMeasured(step, marks)) ?? last;
}

/** Whether a step under way still waits for a probe that is taken to be in the food before it. */
export function isHeldBefore(
  { steps, marks }: { steps: readonly LiveStep[]; marks: Marks },
  { number, stepId }: { number: number; stepId: string },
  now: string,
): boolean {
  const uses = usesByProbe(steps, marks).get(number) ?? [];
  const begun = uses.filter(({ step }) => !isAfter(step.start, now));
  const hasBegun = begun.some(({ step }) => step.id === stepId);
  return hasBegun && holderOf(begun, marks)?.step.id !== stepId;
}
