/**
 * A probe moved from one thing to another goes on saying how hot the first was. Until it has settled,
 * what it sends is kept but does not count. What a person types in always does.
 */
import { omit, takenAt, type LiveStep, type StepProbe } from '@cooking-assistant/core';
import live from '../config/live.json';
import { probeSource } from './house.ts';
import type { Point, Reading, ReadingStore } from './readings.ts';
import type { LiveRecord } from './record.ts';
import type { RunningCook } from './running.ts';
import { isAfter, secondsBetween } from './time.ts';

const rule = live.settling;

/**
 * Whether a probe has stopped falling. One as hot as its new food should get, when it was put there,
 * may not have been moved yet, so it has to be seen to fall first.
 */
export function hasSettled(sent: readonly Point[], target: number): boolean {
  const [first] = sent;
  const last = sent.at(-1);
  if (!first || !last) return false;
  const before = sent.findLast(({ at }) => secondsBetween(at, last.at) >= rule.overSeconds);
  if (!before || before.value - last.value > rule.mostFall) return false;
  const lowest = Math.min(...sent.map(({ value }) => value));
  return first.value < target || first.value - lowest >= rule.leastFallWhenHot;
}

/** Somebody typed in what the probe itself was just saying, so it is telling the truth. */
const agrees = (typed: Reading, sent: readonly Point[]): boolean => {
  const last = sent.at(-1);
  return (
    last !== undefined &&
    Math.abs(secondsBetween(last.at, typed.at)) <= live.staleProbeAfterSeconds &&
    Math.abs(last.value - (typed.value ?? NaN)) <= rule.agreesWithin
  );
};

function withProbe(record: LiveRecord, from: StepProbe, to: StepProbe): LiveRecord {
  const change = (step: LiveStep): LiveStep =>
    step.probes?.includes(from)
      ? { ...step, probes: step.probes.map((probe) => (probe === from ? to : probe)) }
      : step;
  return { ...record, steps: record.steps.map(change) };
}

/** The probe a reading is from, in the food it is in at the time, if it is settling there. */
function settlingIn({ steps, marks }: LiveRecord, starts: Map<string, string>, reading: Reading) {
  if (reading.kind !== 'core-temperature') return undefined;
  const uses = steps
    .filter(({ id }) => marks[id]?.mark !== 'skipped')
    .flatMap(({ id, start, probes = [] }) =>
      probes.map((probe) => ({
        probe,
        taken: takenAt({ start: starts.get(id) ?? start }, probe),
      })),
    )
    .filter(
      ({ probe, taken }) =>
        probeSource(probe.number) === reading.source && !isAfter(taken, reading.at),
    )
    .sort((a, b) => Date.parse(a.taken) - Date.parse(b.taken));
  const last = uses.at(-1);
  return last?.probe.settling ? last : undefined;
}

/** Keeps new readings, each as counting or not, and notes which probes have settled. */
export function keepReadings(
  { record, steps }: Pick<RunningCook, 'record' | 'steps'>,
  readings: Reading[],
  store: ReadingStore,
): LiveRecord {
  const starts = new Map(steps.map(({ id, start }) => [id, start]));
  const inOrder = readings.toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return inOrder.reduce((held, reading) => {
    const use = settlingIn(held, starts, reading);
    if (!use) {
      store.add([reading]);
      return held;
    }
    const { probe, taken } = use;
    const sent = store.settling(probe.number, taken);
    const point = { at: reading.at, value: reading.value ?? NaN };
    const isOver = reading.typed
      ? agrees(reading, sent)
      : hasSettled([...sent, point], probe.target);
    store.add([isOver || reading.typed ? reading : { ...reading, settling: true }]);
    return isOver
      ? withProbe(held, probe, { ...omit(probe, ['settling']), countsFrom: reading.at })
      : held;
  }, record);
}

/** When a probe can first say something about a new place: after all it has said so far. */
export function placedAt(store: ReadingStore, number: number, now: string): string {
  const last = store.lastAt(number);
  return last && !isAfter(now, last) ? new Date(Date.parse(last) + 1).toISOString() : now;
}

/**
 * Where a plan puts one probe in several things in turn, it settles in each. Which comes first can
 * change during the cook, so that is every one of them. It starts to settle when its step begins.
 */
export function settlingInTurn(steps: readonly LiveStep[]): LiveStep[] {
  const uses = steps.flatMap(({ probes = [] }) => probes.map(({ number }) => number));
  const isShared = (number: number) => uses.indexOf(number) !== uses.lastIndexOf(number);
  return steps.map((step) =>
    step.probes?.some(({ number }) => isShared(number))
      ? {
          ...step,
          probes: step.probes.map((probe) =>
            isShared(probe.number) ? { ...probe, settling: true } : probe,
          ),
        }
      : step,
  );
}
