/** What is learned about the equipment from a meal cooked at home. */
import type { MeasuredList } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { env } from 'cloudflare:workers';
import { cookObject } from '../store/cooks.ts';
import { unwrap } from '../live/outcome.ts';
import { runJob } from '../assistant/run.ts';
import { scriptedModel, toldTo } from '../test/model.ts';
import { house } from '../test/app.ts';
import { measuredIn } from './measured.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { expectKept } from '../test/contracts.ts';

const ROAST = 'example-roast/roast';
const HEAT = 'example-roast/heat';

let client: CookedClient;
beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  client = await cooking();
});
afterEach(() => vi.useRealTimers());

const measured = async () =>
  (await client.get<MeasuredList>('GET', '/private/kitchen/measured')).measured;
const mark = (step: string, body: object = { mark: 'done' }) =>
  client.ask('POST', `/cooks/${client.cook}/steps/${encodeURIComponent(step)}`, body);
const finish = () => client.ask('POST', `/cooks/${client.cook}/finish`);

const history = async () => unwrap(await cookObject(env, client.cook).history());

async function roastStep() {
  const { steps } = await history();
  const step = steps.find(({ id }) => id === ROAST);
  if (!step) throw new Error('There is no roast');
  return step;
}

/** The oven is hot and the bird goes in, this long after the plan said. Nobody taps on a whole second. */
async function birdGoesIn(late = 0) {
  vi.setSystemTime(Date.parse((await roastStep()).start) + late * 60_000 + 736);
  await mark(HEAT);
  return roastStep();
}

const theRoast = async () => (await measured()).find(({ step }) => step.startsWith('Roast'));

/** Both probes at these temperatures, this long after the bird went in. */
const bothRead = (start: string, minutes: number, value: number) =>
  probesRead(start, minutes, [value, value]);

async function probesRead(start: string, minutes: number, values: number[]) {
  const time = Date.parse(start) + minutes * 60_000;
  vi.setSystemTime(time);
  const at = new Date(time).toISOString();
  const readings = values.map((value, index) => ({
    ...{ source: `probe-${index + 1}`, kind: 'core-temperature', value, at },
  }));
  expect((await house('POST', '/ingest/readings', { readings })).status).toBe(204);
}

test('a fast roast is remembered with its setting, weight, times and what the probes read', async () => {
  await expectKept(
    await client.ask('GET', '/private/kitchen/measured'),
    'kitchen-measured',
    'nothing',
  );
  const { start } = await birdGoesIn();
  await bothRead(start, 1, 5);
  await bothRead(start, 60, 60);
  await bothRead(start, 80, 76);
  await mark(ROAST);
  expect(await measured()).toEqual([]);
  await finish();
  const [roast] = (await measured()).filter(({ step }) => step.startsWith('Roast'));
  expect(roast).toMatchObject({
    ...{ equipment: 'main-oven', setting: { mode: 'fan', temperature: 160 } },
    ...{ date: '2031-01-05', recipe: 'Example roast bird' },
    heaviest: { item: 'bird', kilograms: 2.5 },
    ...{ plannedMinutes: 115, minutes: 80 },
    ...{ startedBy: 'person', endedBy: 'probe' },
  });
  expect(roast?.probes[0]).toMatchObject({ target: 75, from: 5, to: 76 });
  await expectKept(await client.ask('GET', '/private/kitchen/measured'), 'kitchen-measured', 'ok');
  const model = scriptedModel({ answer: 'Not today.', ideas: [] });
  await runJob(env, model, { job: 'ideas', text: 'A roast?', context: {} }, 'sam');
  expect(toldTo(model).facts['measured']).toContainEqual(roast);
});

test('a step nobody did, or somebody skipped, teaches nothing', async () => {
  const { start } = await roastStep();
  vi.setSystemTime(Date.parse(start) + 60 * 60_000);
  await mark(ROAST, { mark: 'skipped' });
  await finish();
  expect((await measured()).filter(({ step }) => step.startsWith('Roast'))).toEqual([]);
});

test('without a probe a tap is believed, and says it was only a tap', async () => {
  const { start } = await roastStep();
  vi.setSystemTime(Date.parse(start) + 90 * 60_000);
  await mark(ROAST);
  await finish();
  const [roast] = (await measured()).filter(({ step }) => step.startsWith('Roast'));
  expect(roast).toMatchObject({ minutes: 90, endedBy: 'person', probes: [] });
});

test('a meal cooked somewhere else says nothing about the ovens at home', async () => {
  const { start } = await roastStep();
  vi.setSystemTime(Date.parse(start) + 90 * 60_000);
  await mark(ROAST);
  await finish();
  await env.DB.prepare("UPDATE cooks SET mode = 'away'").run();
  expect(await measured()).toEqual([]);
});

test('a bird that went in late is timed from when the oven was marked as hot', async () => {
  const { start } = await birdGoesIn(30);
  await bothRead(start, 1, 5);
  await bothRead(start, 80, 76);
  await finish();
  expect(await theRoast()).toMatchObject({ minutes: 80, startedBy: 'person', endedBy: 'probe' });
});

test('a start nobody marked is only the plan, and says so', async () => {
  const { start } = await roastStep();
  await bothRead(start, 1, 5);
  await bothRead(start, 30, 5);
  await bothRead(start, 110, 76);
  await mark(ROAST);
  await finish();
  expect(await theRoast()).toMatchObject({ minutes: 110, startedBy: 'plan', endedBy: 'probe' });
});

test('a probe that reached its target ends the time, though nobody tapped', async () => {
  const { start } = await birdGoesIn();
  await bothRead(start, 1, 5);
  await bothRead(start, 80, 76);
  vi.setSystemTime(Date.parse(start) + 200 * 60_000);
  await finish();
  expect(await theRoast()).toMatchObject({ minutes: 80, endedBy: 'probe' });
});

test('keeping food warm teaches nothing about speed', async () => {
  const { start } = await birdGoesIn();
  await bothRead(start, 80, 76);
  const cooked = await history();
  const about = (recipe: string) => ({ date: '2031-01-05', recipe });
  const roasts = (kind: 'probe' | 'hold') =>
    measuredIn({ ...cooked, steps: cooked.steps.map((step) => ({ ...step, kind })) }, about).filter(
      ({ step }) => step.startsWith('Roast'),
    );
  expect(roasts('probe')).toHaveLength(1);
  expect(roasts('hold')).toEqual([]);
});

test('a cook that cannot be read does not hide the others', async () => {
  const { start } = await birdGoesIn();
  await bothRead(start, 80, 76);
  await finish();
  await env.DB.prepare(
    `INSERT INTO cooks (id, status, mode, plan, finished_at, created_at)
     SELECT 'lost-cook', status, mode, plan, finished_at, created_at FROM cooks WHERE id = ?`,
  )
    .bind(client.cook)
    .run();
  expect(await theRoast()).toMatchObject({ minutes: 80 });
});

test('food already hot at a start nobody marked is left out, not called fast', async () => {
  const { start } = await roastStep();
  await bothRead(start, 1, 73);
  await bothRead(start, 49, 76);
  await finish();
  expect(await theRoast()).toBeUndefined();
});

test('a probe put in late still counts when somebody marked the start', async () => {
  const { start } = await birdGoesIn();
  await bothRead(start, 60, 60);
  await bothRead(start, 80, 76);
  await finish();
  expect(await theRoast()).toMatchObject({ minutes: 80, startedBy: 'person' });
});

test('food already hot when somebody marks the start is left out, because the mark was late', async () => {
  const { start } = await birdGoesIn(40);
  await bothRead(start, 1, 73);
  await bothRead(start, 49, 76);
  await finish();
  expect(await theRoast()).toBeUndefined();
});

test('a first reading that is hot leaves out an unmarked start, even when it comes late', async () => {
  const { start } = await roastStep();
  await bothRead(start, 15, 73);
  await bothRead(start, 49, 76);
  await finish();
  expect(await theRoast()).toBeUndefined();
});

test('a probe moved in from hotter food says nothing about how this food began', async () => {
  const { start } = await roastStep();
  await probesRead(start, 1, [5, 70]);
  await probesRead(start, 60, [55, 50]);
  await probesRead(start, 80, [76, 76]);
  const cooked = await history();
  const since = new Date(Date.parse(start) + 50 * 60_000).toISOString();
  const steps = cooked.steps.map((step) => ({
    ...step,
    ...(step.probes && {
      probes: step.probes.map((probe) => (probe.number === 2 ? { ...probe, since } : probe)),
    }),
  }));
  const about = (recipe: string) => ({ date: '2031-01-05', recipe });
  const roasts = (as: typeof steps) =>
    measuredIn({ ...cooked, steps: as }, about).filter(({ step }) => step.startsWith('Roast'));
  expect(roasts(steps)[0]).toMatchObject({ minutes: 80, probes: [{ from: 5 }, { from: 50 }] });
  expect(roasts(cooked.steps)).toEqual([]);
});

test("at the cook's own pace only a step somebody started is timed, and from when they did", async () => {
  const { start } = await birdGoesIn();
  await bothRead(start, 80, 76);
  const cooked = await history();
  const about = (recipe: string) => ({ date: '2031-01-05', recipe });
  const roasts = (over: object) =>
    measuredIn(
      { ...cooked, pace: 'own', steps: cooked.steps.map((step) => ({ ...step, ...over })) },
      about,
    ).filter(({ step }) => step.startsWith('Roast'));
  // Nobody pressed Start, so its planned start says nothing about the oven.
  expect(roasts({})).toEqual([]);
  expect(roasts({ startedAt: start })).toMatchObject([{ startedBy: 'person' }]);
});
