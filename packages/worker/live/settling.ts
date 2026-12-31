/**
 * A probe moved from one thing to another goes on saying how hot the first was. Until it has settled,
 * what it sends is kept but does not count. What a person types in always does.
 */
import { isStillMeasured, omit, type LiveStep, type StepProbe } from '@cooking-assistant/core';
import live from '../config/live.json';
import { probeSource } from './house.ts';
import { holderOf, usesByProbe, type Use } from './probe-uses.ts';
import type { Point, Reading, ReadingStore } from './readings.ts';
import type { LiveRecord } from './record.ts';
import type { RunningCook } from './running.ts';
import { isAfter, later, secondsBetween } from './time.ts';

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

/** The number of the probe a reading is of the food from. */
const numberOf = ({ kind, source }: Reading, uses: Map<number, Use[]>) =>
  kind === 'core-temperature'
    ? [...uses.keys()].find((number) => probeSource(number) === source)
    : undefined;

/**
 * What a probe says while it is in one food is never about another it is meant for, whenever that
 * begins. It will have to settle there.
 */
function forNoOther(record: LiveRecord, uses: readonly Use[], reading: Reading): LiveRecord {
  const after = later(reading.at, 1);
  return uses
    .filter(({ step, probe }) => isStillMeasured(step, record.marks) && isNew(probe))
    .filter(({ from, probe }) => !probe.settling || isAfter(after, from))
    .reduce(
      (held, { probe }) => withProbe(held, probe, { ...probe, settling: true, countsFrom: after }),
      record,
    );
}

/** What it sent has not begun to count yet. */
const isNew = ({ settling, countsFrom }: StepProbe) =>
  settling === true || countsFrom === undefined;

/** Keeps one reading as counting or not for the food its probe is in. */
function keepFor(record: LiveRecord, use: Use, reading: Reading, store: ReadingStore): LiveRecord {
  const { probe, from } = use;
  const sent = store.settling(probe.number, from);
  const point = { at: reading.at, value: reading.value ?? NaN };
  const isOver = reading.typed ? agrees(reading, sent) : hasSettled([...sent, point], probe.target);
  store.add([isOver || reading.typed ? reading : { ...reading, settling: true }]);
  if (isOver) {
    return withProbe(record, probe, { ...omit(probe, ['settling']), countsFrom: reading.at });
  }
  return probe.settling ? record : withProbe(record, probe, { ...probe, settling: true });
}

/** Keeps new readings, each as counting or not, and notes which probes have settled. */
export function keepReadings(
  { record, steps }: Pick<RunningCook, 'record' | 'steps'>,
  readings: Reading[],
  store: ReadingStore,
): LiveRecord {
  const times = new Map(steps.map(({ id, start }) => [id, start]));
  const inOrder = readings.toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return inOrder.reduce((held, reading) => {
    const timed = held.steps.map((step) => ({ ...step, start: times.get(step.id) ?? step.start }));
    const all = usesByProbe(timed, held.marks);
    const uses = all.get(numberOf(reading, all) ?? NaN) ?? [];
    const begun = uses.filter(({ taken }) => !isAfter(taken, reading.at));
    const holder = holderOf(begun, held.marks);
    if (!holder) {
      store.add([reading]);
      return held;
    }
    const rest = forNoOther(
      held,
      uses.filter((use) => use !== holder),
      reading,
    );
    // The first food has nothing before it for the probe to be hot from.
    const { settling, countsFrom } = holder.probe;
    if (settling || (countsFrom === undefined && begun[0] !== holder)) {
      return keepFor(rest, holder, reading, store);
    }
    store.add([reading]);
    return rest;
  }, record);
}

/** When a probe can first say something about a new place: after all it has said so far. */
export function placedAt(store: ReadingStore, number: number, now: string): string {
  const last = store.lastAt(number);
  return last && !isAfter(now, last) ? later(last, 1) : now;
}
