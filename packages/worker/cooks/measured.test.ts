/** What is learned about the equipment from a meal cooked at home. */
import type { MeasuredList } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { env } from 'cloudflare:workers';
import { cookObject } from '../store/cooks.ts';
import { unwrap } from '../live/outcome.ts';
import { runJob } from '../assistant/run.ts';
import { scriptedModel, toldTo } from '../test/model.ts';
import { house } from '../test/app.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { expectKept } from '../test/contracts.ts';

const ROAST = 'example-roast/roast';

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

async function roastStep() {
  const { steps } = unwrap(await cookObject(env, client.cook).history());
  const step = steps.find(({ id }) => id === ROAST);
  if (!step) throw new Error('There is no roast');
  return step;
}

/** Both probes at these temperatures, this long after the bird went in. */
async function bothRead(start: string, minutes: number, value: number) {
  const time = Date.parse(start) + minutes * 60_000;
  vi.setSystemTime(time);
  const at = new Date(time).toISOString();
  const readings = [1, 2].map((probe) => ({
    ...{ source: `probe-${probe}`, kind: 'core-temperature', value, at },
  }));
  expect((await house('POST', '/ingest/readings', { readings })).status).toBe(204);
}

test('a fast roast is remembered with its setting, weight, times and what the probes read', async () => {
  await expectKept(
    await client.ask('GET', '/private/kitchen/measured'),
    'kitchen-measured',
    'nothing',
  );
  const { start } = await roastStep();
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
    ...{ plannedMinutes: 115, minutes: 80, endedBy: 'probe' },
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
