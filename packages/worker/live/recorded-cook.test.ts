/** A real probe's readings, played through a whole cook that is ready well before its plan. */
import type { LiveStep } from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import curves from '../../../tests/fixtures/core/probe-curves.json';
import { addActiveCook, cookObject } from '../store/cooks.ts';
import { fakeOutside, freshStore, house } from '../test/app.ts';
import { startClock } from '../test/clock.ts';
import { unwrap } from './outcome.ts';
import { seedFor } from './seeds.ts';
import { MINUTE } from './time.ts';

const { readings, target } = curves.frequent;
const played = readings.map(({ at, value }) => ({
  minute: (Date.parse(at) - Date.parse(readings[0]?.at ?? at)) / MINUTE,
  value,
}));
const READY = 65;

let begin: number;
beforeEach(async () => {
  fakeOutside();
  startClock();
  await freshStore();
  begin = Date.now();
});
afterEach(() => vi.useRealTimers());

const at = (minutes: number) => new Date(begin + minutes * MINUTE).toISOString();
const span = (minutes: number) => ({ planned: minutes, min: minutes, max: minutes });

/** Planned for 100 minutes, then a rest of 15 that can last 30, then the table. */
async function startRoast({ restCanLast = 30, hasPrep = false } = {}) {
  const step = (id: string, [start, end]: [number, number], over: Partial<LiveStep>): LiveStep => ({
    ...{ id, recipeId: null, text: id, changed: false, kind: 'action' as const },
    ...{ start: at(start), end: at(end), minutes: span(end - start) },
    ...over,
  });
  const probes = [{ number: 1, label: 'Middle', target, hold: { minimum: 70, minutes: 2 } }];
  const steps = [
    ...(hasPrep ? [step('prep', [-10, 0], {})] : []),
    step('roast', [0, 100], { kind: 'probe', probes, after: hasPrep ? ['prep'] : [] }),
    step('rest', [100, 115], { kind: 'hold', after: ['roast'], maxMinutes: restCanLast }),
    step('serve', [115, 117], { after: ['rest'], dueBy: at(117) }),
  ];
  const seed = await seedFor(env, { plan: 'example', mode: 'home', now: at(0) });
  await addActiveCook(env, seed);
  const cook = cookObject(env, seed.id);
  await cook.start({ ...seed, courses: [{ name: 'Main', serveAt: at(117) }], steps });
  return { cook, state: async () => unwrap(await cook.state()) };
}

async function read(minute: number, value: number) {
  vi.setSystemTime(begin + minute * MINUTE);
  const reading = { source: 'probe-1', kind: 'core-temperature', value, at: at(minute) };
  expect((await house('POST', '/ingest/readings', { readings: [reading] })).status).toBe(204);
}

test('a real climb is forecast half an hour ahead, and the meal can then be brought forward', async () => {
  const { cook, state } = await startRoast();
  const said = [];
  for (const { minute, value } of played) {
    await read(minute, value);
    const now = await state();
    const eta = now.probes[0]?.forecast?.eta;
    if (eta) said.push({ minute, out: (Date.parse(eta) - Date.parse(at(READY))) / MINUTE });
    if (minute < 31) expect(now.soonerMinutes).toBeUndefined();
  }
  expect(said[0]?.minute).toBeLessThanOrEqual(READY - 30);
  expect(Math.max(...said.map(({ out }) => Math.abs(out)))).toBeLessThan(7);

  const ready = await state();
  expect(ready.steps.find(({ id }) => id === 'roast')).toMatchObject({ status: 'due' });
  expect(ready.behindMinutes).toBe(0);
  const { soonerMinutes: spare = 0 } = ready;
  expect(spare).toBe(35);

  const { state: moved } = unwrap(await cook.shift({ minutes: -spare, actor: 'person' }));
  expect(moved.courses).toEqual([{ name: 'Main', serveAt: at(82) }]);
  expect(moved.steps.find(({ id }) => id === 'rest')).toMatchObject({ start: at(READY) });
  expect(moved).toMatchObject({ problems: [], behindMinutes: 0 });
  expect(moved.soonerMinutes).toBeUndefined();
});

/** Plays the climb to a minute, with whatever came before the roast already marked done. */
async function playedTo(minute: number, restCanLast: number) {
  const roast = await startRoast({ restCanLast, hasPrep: true });
  unwrap(await roast.cook.mark({ stepId: 'prep', mark: 'done', by: 'shared', actor: 'person' }));
  for (const one of played.filter((each) => each.minute <= minute)) {
    await read(one.minute, one.value);
  }
  return roast;
}

test.each([15, 30, 60])(
  'what is offered can be done, after other steps are marked and with a rest that can last %i',
  async (restCanLast) => {
    for (const minute of [60, READY]) {
      const { cook, state } = await playedTo(minute, restCanLast);
      const { soonerMinutes = 0, now, problems } = await state();
      expect(soonerMinutes).toBeGreaterThanOrEqual(30);
      const { state: moved } = unwrap(
        await cook.shift({ minutes: -soonerMinutes, actor: 'person' }),
      );
      expect(moved.behindMinutes).toBe(0);
      const kinds = problems.map(({ kind }) => kind);
      expect(moved.problems.filter(({ kind }) => !kinds.includes(kind))).toEqual([]);
      expect(moved.courses[0]?.serveAt).toBe(at(117 - soonerMinutes));
      const rest = moved.steps.find(({ id }) => id === 'rest');
      if (!rest) throw new Error('no rest');
      expect(Date.parse(rest.end) - Date.parse(rest.start)).toBeGreaterThanOrEqual(15 * MINUTE);
      expect(Date.parse(rest.start)).toBeGreaterThanOrEqual(Date.parse(now) - MINUTE);
      vi.setSystemTime(begin);
      await freshStore();
    }
  },
);
