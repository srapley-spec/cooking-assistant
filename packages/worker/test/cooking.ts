/** A cook of invented foods with no server around it, whose probes are read a minute at a time. */
import { env } from 'cloudflare:workers';
import { omit, type LiveStep, type StepProbe } from '@cooking-assistant/core';
import wording from '../config/wording.json';
import { assignProbe, type ProbeChoice } from '../live/assign-probes.ts';
import { cookAlerts } from '../live/cook-alerts.ts';
import { joinMeal } from '../live/prep.ts';
import { probeStates, withTargets } from '../live/probes.ts';
import { readOff, type Reading, type ReadingStore } from '../live/readings.ts';
import { newRecord } from '../live/record.ts';
import { running } from '../live/running.ts';
import { seedFor } from '../live/seeds.ts';
import { keepReadings, placedAt } from '../live/settling.ts';
import { isAfter, later, MINUTE } from '../live/time.ts';

const START = '2027-01-03T12:00:00.000Z';
const seed = await seedFor(env, { plan: 'example', mode: 'home', now: START });
export const at = (minutes: number) => later(START, minutes * MINUTE);

export const food = (
  id: string,
  [from, to]: [number, number],
  ...probes: StepProbe[]
): LiveStep => ({
  ...{ id, recipeId: 'example', text: id, start: at(from), end: at(to) },
  ...{ kind: 'probe', changed: false, probes },
  places: probes.map(({ label, target }) => ({ label, target })),
});
export const probe = (number: number, label: string, target: number) => ({ number, label, target });

/** The readings, kept as the cook's own store does. */
function memory() {
  const kept: Reading[] = [];
  const of = (number: number, since: string) =>
    kept
      .filter(({ source, at: time }) => source === `probe-${number}` && !isAfter(since, time))
      .toSorted((a, b) => a.at.localeCompare(b.at));
  const curve = (number: number, since: string) =>
    of(number, since).filter(({ settling }) => !settling);
  return {
    curve,
    thinned: curve,
    add: (readings: Reading[]) => kept.push(...readings),
    settling: (number: number, since: string) =>
      of(number, since).filter(({ settling }) => settling),
    lastAt: (number: number) => of(number, START).at(-1)?.at,
  } as unknown as ReadingStore;
}

/** Each probe two foods wait for at once, worked out apart from the code that prevents it. */
function sharedIn(steps: LiveStep[], now: string): string[] {
  const open = steps.filter(({ reachedAt }) => !reachedAt);
  const areTogether = (one: LiveStep, other: LiveStep) =>
    [one, other].every(({ start }) => start <= now) ||
    (one.end > other.start && other.end > one.start);
  return open.flatMap((one) =>
    open
      .filter((other) => one.id < other.id && areTogether(one, other))
      .flatMap((other) =>
        (one.probes ?? [])
          .filter(({ number }) => other.probes?.some((two) => two.number === number))
          .map(({ number }) => `${number} ${one.id} ${other.id}`),
      ),
  );
}

/** A cook of these foods, a minute at a time. */
export function cooking(...steps: LiveStep[]) {
  const store = memory();
  let record = newRecord({ ...seed, courses: [], steps }, START);
  let minute = 0;
  const cook = () => running(record, store, at(minute));
  const step = (id: string) => record.steps.find((one) => one.id === id);
  const keep = (readings: Reading[]) => {
    record = keepReadings(cook(), readings, store);
    record = withTargets(cook(), store, at(minute));
  };
  return {
    step,
    isReady: (id: string) => step(id)?.reachedAt !== undefined,
    probesIn: (id: string) => step(id)?.probes?.map(({ number }) => number),
    says: (number: number) =>
      probeStates(cook(), store, at(minute)).find((one) => one.number === number),
    shared: () => sharedIn(cook().steps, at(minute)),
    checks: () =>
      cookAlerts(cook(), store).filter(({ text }) => text.startsWith(wording.checkTemperature)),
    /** One value a minute from each probe named. */
    send(values: Record<number, number>) {
      minute += 1;
      keep(
        Object.entries(values).map(([number, value]) => ({
          ...{ source: `probe-${number}`, kind: 'core-temperature', value, at: at(minute) },
        })),
      );
    },
    type: (number: number, value: number) => {
      keep([readOff(number, value, at(minute))]);
    },
    /** A meal with these foods is started while only prep was going on. */
    join(...added: LiveStep[]) {
      const meal = { ...seed, id: 'joined', courses: [], steps: added };
      record = joinMeal({ ...record, prepOnly: true }, meal, at(minute));
    },
    mark(id: string, as: 'done' | 'skipped') {
      const mark = { mark: as, at: at(minute), by: 'shared' };
      record = { ...record, marks: { ...record.marks, [id]: mark } };
    },
    unmark(id: string) {
      record = { ...record, marks: omit(record.marks, [id]) };
    },
    wait: (minutes: number) => (minute += minutes),
    move(number: number, place: ProbeChoice['place']) {
      record = assignProbe(
        cook(),
        { number, place },
        { now: at(minute), placed: (one) => placedAt(store, one, at(minute)) },
      );
      record = withTargets(cook(), store, at(minute));
    },
  };
}
