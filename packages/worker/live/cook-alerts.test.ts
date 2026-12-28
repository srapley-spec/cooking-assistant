/** When people are asked to check a temperature themselves, and when they must not be. */
import { env } from 'cloudflare:workers';
import type { LiveStep } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import live from '../config/live.json';
import wording from '../config/wording.json';
import { cookAlerts } from './cook-alerts.ts';
import type { Point, ReadingStore } from './readings.ts';
import { newRecord, type LiveRecord } from './record.ts';
import { running } from './running.ts';
import { seedFor } from './seeds.ts';
import { later, MINUTE, SECOND } from './time.ts';

const START = '2027-01-03T12:00:00.000Z';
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

const seed = await seedFor(env, { plan: 'example', mode: 'away', now: START });

/** The times people would be asked to check, given the last thing each probe said. */
function checks(
  steps: LiveStep[],
  over: Partial<LiveRecord> = {},
  last: Record<number, Point> = {},
) {
  const curve = (probe: number) => (last[probe] ? [last[probe]] : []);
  const readings = { curve, thinned: curve } as unknown as ReadingStore;
  const record = { ...newRecord({ ...seed, courses: [], steps }, START), ...over };
  return cookAlerts(running(record, readings, at(61)), readings)
    .filter(({ text }) => text.startsWith(wording.checkTemperature))
    .map((alert) => [...alert.stepIds, alert.at]);
}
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
