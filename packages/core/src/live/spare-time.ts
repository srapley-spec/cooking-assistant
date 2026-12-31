import { minutesToMs, msToMinutes, toMs } from '../time.ts';
import type { CookState, CookStep } from './types.ts';

/** Less than this is not worth moving a meal for. */
const WORTH_MOVING = 10;

/** A hold nobody gave a length keeps the one it has. */
const plannedLength = ({ minutes, start, end }: CookStep): number =>
  minutes ? minutesToMs(minutes.planned) : toMs(end) - toMs(start);

/** When what waits for a step could begin. A hold lasts as long as it is let, so its plan counts. */
const freeAt = (step: CookStep): number =>
  step.kind === 'hold' && !step.marked ? toMs(step.start) + plannedLength(step) : toMs(step.end);

/** The latest a step could start and still end on time. A hold stretched to fill a gap gives it back. */
const latestStart = (step: CookStep): number =>
  step.kind === 'hold'
    ? Math.max(toMs(step.start), toMs(step.end) - plannedLength(step))
    : toMs(step.start);

/** Whether a probe has shown, or as good as shown, when its food is ready. */
const isKnown = (step: CookStep, probes: CookState['probes']): boolean =>
  step.kind === 'probe' &&
  step.status !== 'not-started' &&
  step.status !== 'skipped' &&
  (!step.estimated ||
    probes.some(({ stepId, forecast }) => stepId === step.id && forecast?.confidence === 'high'));

/**
 * How many minutes sooner everything still to start could start, once a probe has said when its
 * food is ready. Zero when nothing could. What waits for a step still to start moves with it, so
 * only what waits for the clock, or for something begun, holds the meal back.
 */
export function spareMinutes({ steps, probes, now }: CookState): number {
  if (!steps.some((step) => isKnown(step, probes))) return 0;
  const begun = new Map(
    steps
      .filter(({ status }) => status !== 'not-started' && status !== 'skipped')
      .map((step) => [step.id, freeAt(step)]),
  );
  const spare = steps
    .filter(({ status, timeSet }) => status === 'not-started' && !timeSet)
    .map((step) => {
      const waitsFor = (step.after ?? []).flatMap((id) => begun.get(id) ?? []);
      return msToMinutes(latestStart(step) - Math.max(toMs(now), ...waitsFor));
    });
  return spare.length === 0 ? 0 : Math.max(0, Math.floor(Math.min(...spare)));
}

/** How much sooner a meal running early could be eaten. Zero when that is not worth saying. */
export function earlyMinutes(cook: CookState): number {
  if (cook.finished || cook.behindMinutes > 0) return 0;
  const spare = spareMinutes(cook);
  return spare < WORTH_MOVING ? 0 : spare;
}
