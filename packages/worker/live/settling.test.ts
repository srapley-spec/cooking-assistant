/** What a probe says after a person moves it, and food left with no probe in one of its parts. */
import { env } from 'cloudflare:workers';
import type { LiveStep, StepProbe } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import wording from '../config/wording.json';
import { assignProbe, type ProbeChoice } from './assign-probes.ts';
import { cookAlerts } from './cook-alerts.ts';
import { probeStates, withTargets } from './probes.ts';
import { readOff, type Reading, type ReadingStore } from './readings.ts';
import { newRecord } from './record.ts';
import { running } from './running.ts';
import { seedFor } from './seeds.ts';
import { hasSettled, keepReadings, placedAt } from './settling.ts';
import { isAfter, later, MINUTE } from './time.ts';

const START = '2027-01-03T12:00:00.000Z';
const seed = await seedFor(env, { plan: 'example', mode: 'home', now: START });
const at = (minutes: number) => later(START, minutes * MINUTE);

const food = (id: string, [from, to]: [number, number], ...probes: StepProbe[]): LiveStep => ({
  ...{ id, recipeId: 'example', text: id, start: at(from), end: at(to) },
  ...{ kind: 'probe', changed: false, probes },
  places: probes.map(({ label, target }) => ({ label, target })),
});
const probe = (number: number, label: string, target: number) => ({ number, label, target });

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

/** A cook of these foods, a minute at a time. */
function cooking(...steps: LiveStep[]) {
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

const BIRD = probe(1, 'Bird', 95);
const BEEF = probe(2, 'Beef', 38);
const inBeef = { stepId: 'beef', label: 'Beef' };

test('a probe lifted from hot food into cold counts only once it has stopped falling', () => {
  const cook = cooking(food('bird', [0, 90], BIRD), food('beef', [0, 90], BEEF));
  cook.send({ 1: 85, 2: 8 });
  cook.move(1, inBeef);
  // Left in the bird for two minutes, then falling slowly past what the beef is to reach.
  for (const value of [85, 85.5, 81, 64, 52, 45, 41, 37, 30, 24, 19, 15, 12.5, 10.5]) {
    cook.send({ 1: value });
    expect(cook.isReady('beef')).toBe(false);
    expect(cook.says(1)).toMatchObject({ value: null, forecast: null, settling: { value } });
  }
  cook.send({ 1: 9.8 });
  expect(cook.says(1)).toMatchObject({ value: 9.8 });
  expect(cook.says(1)?.settling).toBeUndefined();
  cook.send({ 1: 38 });
  expect(cook.isReady('beef')).toBe(true);
});

test('what the house sends after a temperature is typed in still has to settle', () => {
  const cook = cooking(food('bird', [0, 90], BIRD), food('beef', [0, 90], BEEF));
  cook.send({ 1: 85, 2: 8 });
  cook.move(1, inBeef);
  cook.wait(0.2);
  cook.type(1, 9);
  cook.send({ 1: 81 });
  cook.send({ 1: 64 });
  expect(cook.isReady('beef')).toBe(false);
  expect(cook.says(1)).toMatchObject({ value: 9 });
});

test('a temperature typed in that agrees with the probe shows that it has settled', () => {
  const cook = cooking(food('bird', [0, 90], BIRD), food('beef', [0, 90], BEEF));
  cook.send({ 1: 45, 2: 40 });
  cook.move(1, { stepId: 'beef', label: 'Beef' });
  cook.send({ 1: 41 });
  cook.type(1, 40);
  expect(cook.says(1)?.settling).toBeUndefined();
  expect(cook.isReady('beef')).toBe(true);
});

test.each([
  ['nothing sent', [], false],
  ['sent once', [[0, 20]], false],
  [
    'steady for less than a minute',
    [
      [0, 20],
      [0.5, 20],
    ],
    false,
  ],
  [
    'steady for a minute',
    [
      [0, 20],
      [1, 20],
    ],
    true,
  ],
  [
    'falling',
    [
      [0, 55],
      [1, 50],
    ],
    false,
  ],
  [
    'hot and never seen to fall',
    [
      [0, 85],
      [5, 86],
    ],
    false,
  ],
  [
    'hot, fallen and steady',
    [
      [0, 85],
      [2, 20],
      [3, 19.5],
    ],
    true,
  ],
])('settled or not: %s', (_, sent, settled) => {
  const points = sent.map(([minute = 0, value = 0]) => ({ at: at(minute), value }));
  expect(hasSettled(points, 60)).toBe(settled);
});

test('a probe wanted for something later goes on counting where it is now', () => {
  const cook = cooking(food('beef', [0, 30], BEEF), food('late', [60, 90], probe(3, 'Late', 30)));
  cook.send({ 2: 20 });
  cook.move(2, { stepId: 'late', label: 'Late' });
  expect(cook.probesIn('beef')).toEqual([2]);
  cook.send({ 2: 30 });
  expect(cook.says(2)).toMatchObject({ label: 'Beef', value: 30 });
  cook.send({ 2: 38 });
  expect(cook.isReady('beef')).toBe(true);
  // Once that has begun, what the probe says of the beef does not count for it.
  cook.wait(60);
  cook.send({ 2: 55 });
  expect(cook.isReady('late')).toBe(false);
});

const BREAST = probe(1, 'Breast', 70);
const THIGH = probe(2, 'Thigh', 75);
const inThigh = { stepId: 'whole', label: 'Thigh' };
const whole = { ...food('whole', [0, 90], BREAST, THIGH), allProbes: true };
const other = food('other', [0, 90], probe(3, 'Other', 95));

test.each([
  ['taken out', null],
  ['put in something else', { stepId: 'other', label: 'Leg', target: 95, food: null }],
])('a part whose probe is %s is not ready because the others are', (_, place) => {
  const cook = cooking(whole, other);
  cook.send({ 1: 71, 2: 60 });
  cook.move(2, place);
  cook.send({ 1: 72 });
  expect(cook.isReady('whole')).toBe(false);
  expect(cook.step('whole')?.places).toContainEqual({ label: 'Thigh', target: 75, emptied: true });
  const [check] = cook.checks().filter(({ stepIds }) => stepIds.includes('whole'));
  expect(check).toMatchObject({ at: at(1) });
  expect(check?.text).toContain('Thigh: it should reach 75 degrees.');
  expect(check?.text).not.toContain('Breast');
  // With a probe there again, that decides.
  cook.move(4, inThigh);
  cook.send({ 1: 73, 4: 66 });
  cook.send({ 1: 73, 4: 67 });
  expect(cook.isReady('whole')).toBe(false);
  cook.send({ 1: 73, 4: 75 });
  expect(cook.isReady('whole')).toBe(true);
});

test('while another part is still cooking, both are to be checked at the planned end', () => {
  const cook = cooking(whole);
  cook.send({ 1: 40, 2: 40 });
  cook.move(2, null);
  const [check] = cook.checks();
  expect(check?.text).toContain('Breast');
  expect(check?.text).toContain('Thigh');
  expect(check).toMatchObject({ at: at(90) });
});

test('a part the plan never had a probe for does not keep food waiting', () => {
  const places = [...(whole.places ?? [])];
  const cook = cooking({ ...whole, places, probes: [BREAST] });
  cook.send({ 1: 71 });
  expect(cook.isReady('whole')).toBe(true);
});

test('food waited for again does not share its probe with a dish that overlaps it', () => {
  const late = food('late', [30, 100], probe(3, 'Late', 50));
  const cook = cooking(food('beef', [0, 90], BEEF), late);
  cook.send({ 2: 39 });
  expect(cook.isReady('beef')).toBe(true);
  cook.move(3, inBeef);
  expect(cook.isReady('beef')).toBe(false);
  expect(cook.probesIn('beef')).toEqual([3]);
  expect(cook.probesIn('late')).not.toContain(3);
});
