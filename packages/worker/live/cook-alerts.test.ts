/** When people are asked to check a temperature themselves, and when they must not be. */
import { env } from 'cloudflare:workers';
import type { LiveStep } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import timings from '../config/alerts.json';
import live from '../config/live.json';
import wording from '../config/wording.json';
import { cookAlerts } from './cook-alerts.ts';
import type { Point, ReadingStore } from './readings.ts';
import { newRecord, type LiveRecord } from './record.ts';
import { running } from './running.ts';
import { seedFor } from './seeds.ts';
import { later, MINUTE, SECOND } from './time.ts';

const START = '2027-01-03T12:00:00.000Z';
const seed = await seedFor(env, { plan: 'example', mode: 'away', now: START });
const at = (minutes: number) => later(START, minutes * MINUTE);

const joint: LiveStep = {
  ...{ id: 'joint', recipeId: 'example', text: 'Roast', start: at(0), end: at(60) },
  ...{ kind: 'probe', changed: false },
  probes: [
    { number: 1, label: 'Thick end', target: 60 },
    { number: 2, label: 'Thin end', target: 60 },
  ],
};
const second: LiveStep = { ...joint, id: 'second', after: ['joint'], start: at(60), end: at(90) };

/** What people would be asked to check, given the last thing each probe said. */
function asked(
  steps: LiveStep[],
  over: Partial<LiveRecord> = {},
  last: Record<number, Point | Point[]> = {},
) {
  const curve = (probe: number) => [last[probe] ?? []].flat();
  const readings = { curve, thinned: curve } as unknown as ReadingStore;
  const record = { ...newRecord({ ...seed, courses: [], steps }, START), ...over };
  return cookAlerts(running(record, readings, at(61)), readings).filter(({ text }) =>
    text.startsWith(wording.checkTemperature),
  );
}
const checks = (...given: Parameters<typeof asked>) =>
  asked(...given).map((alert) => [...alert.stepIds, alert.at]);
const said = (minute: number, value = 40): Point => ({ at: at(minute), value });
const silentAfter = (minute: number) => later(at(minute), live.staleProbeAfterSeconds * SECOND);
const done = { joint: { mark: 'done', at: at(50), by: 'shared' } } as const;

test('a silent probe is checked at the planned end', () => {
  expect(checks([joint])).toEqual([['joint', at(60)]]);
});

test('nobody is asked about a step that is marked', () => {
  expect(checks([joint], { marks: done })).toEqual([]);
});

test('a step held up by another probe is not checked until that one is done', () => {
  expect(checks([joint, second])).toEqual([['joint', at(60)]]);
  expect(checks([joint, second], { marks: done })).toEqual([['second', at(90)]]);
});

test('nothing is asked once the cook has ended', () => {
  expect(checks([joint], { finishedAt: at(61) })).toEqual([]);
});

test('where any probe will do, one that still reports is enough', () => {
  expect(checks([joint], {}, { 1: said(59) })).toEqual([['joint', silentAfter(59)]]);
  expect(checks([joint], {}, { 1: said(59), 2: said(30) })).toEqual([['joint', silentAfter(59)]]);
});

test('where every probe is needed, the quietest decides', () => {
  const all = { ...joint, allProbes: true };
  expect(checks([all], {}, { 1: said(59.5), 2: said(59) })).toEqual([['joint', silentAfter(59)]]);
  expect(checks([all], {}, { 1: said(59) })).toEqual([['joint', at(60)]]);
  // One that has got there has nothing more to say.
  expect(checks([all], {}, { 1: said(30, 61), 2: said(59) })).toEqual([['joint', silentAfter(59)]]);
});

const HOLD = { minimum: 70, minutes: 2 };
const [thick, thin] = [1, 2].map((number) => ({
  number,
  label: `End ${number}`,
  target: 70,
  hold: HOLD,
}));
const held = { ...joint, probes: [thick, thin] } as LiveStep;
const one = { ...joint, probes: [thick] } as LiveStep;

test('hot food that has to stay hot is looked at again once it has, and people are told why', () => {
  // After the planned end, and well before it.
  for (const minute of [65, 30]) {
    const [check, ...others] = asked([one], {}, { 1: said(minute, 70) });
    expect(others).toEqual([]);
    expect(check?.at).toBe(at(minute + HOLD.minutes));
    expect(check?.text).toBe(
      'Check the temperature. End 1: it has to stay at 70 degrees or above for 2 minutes.',
    );
  }
  const [short] = asked([one], {}, { 1: said(65, 69) });
  expect(short?.at).toBe(at(65 + timings.recheckAfterMinutes));
  expect(short?.text).toContain('it should reach 70 degrees');
});

test('where any probe will do, the first to have stayed hot decides', () => {
  const last = { 1: said(30, 71), 2: said(29, 70) };
  expect(checks([held], {}, last)).toEqual([['joint', at(31)]]);
  expect(checks([held], {}, { ...last, 2: said(31) })).toEqual([['joint', at(32)]]);
});

test('where every probe is needed, one still short decides, then the last to have stayed hot', () => {
  const all = { ...held, allProbes: true };
  const short = checks([all], {}, { 1: said(64, 70), 2: said(65) });
  expect(short).toEqual([['joint', at(65 + timings.recheckAfterMinutes)]]);
  expect(checks([all], {}, { 1: said(30, 70) })).toEqual([['joint', at(60)]]);
  expect(checks([all], {}, { 1: said(30, 70), 2: said(31, 70) })).toEqual([['joint', at(33)]]);
  const ready = [said(28, 70), said(30, 70)];
  expect(checks([all], {}, { 1: ready, 2: said(29, 70) })).toEqual([['joint', at(31)]]);
});
