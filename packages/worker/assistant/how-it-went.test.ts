/** What a debrief is told about the times and temperatures of the cook. */
import { env } from 'cloudflare:workers';
import type { CookRecord } from '@cooking-assistant/core';
import { afterEach, expect, test, vi } from 'vitest';
import { cook as lunch } from '../../../tests/fixtures/index.ts';
import config from '../config/assistant.json';
import { cooking } from '../test/cooked.ts';
import { scriptedModel, toldTo } from '../test/model.ts';
import { privateClient } from '../test/private.ts';
import { howItWent } from './how-it-went.ts';
import { runJob } from './run.ts';

afterEach(() => vi.useRealTimers());

const at = (minute: number) => new Date(Date.UTC(2031, 0, 5, 12, minute)).toISOString();
const roast = (readings: number[], target: number | undefined = 60) => ({
  ...{ number: 1, step: 'example-roast/roast', place: 'thigh', target },
  readings: readings.map((value, minute) => ({ at: at(minute), value })),
});

async function toldAtDebrief(cook: string) {
  const model = scriptedModel({ feedback: [], changes: [] });
  await runJob(env, model, { job: 'debrief', text: 'It was late.', context: { cook } }, 'sam');
  return {
    went: toldTo(model).facts['howItWent'] as ReturnType<typeof howItWent>,
    input: model.asked[0]?.input ?? '',
  };
}

test('a debrief is told how late a step was, what the probe read, and nothing typed in', async () => {
  const client = await cooking();
  const active = `/cooks/${client.cook}`;
  await client.ask('POST', `${active}/timers`, { text: 'Ring Robin', minutes: 5 });
  const history = await env.COOKS.get(env.COOKS.idFromName(client.cook)).history();
  if (!history.ok) throw new Error('There is no history');
  const planned = history.value.planned['example-soup/simmer'];
  vi.setSystemTime(Date.parse(planned?.end ?? '') + 12 * 60_000);
  await client.ask('POST', `${active}/steps/${encodeURIComponent('example-soup/simmer')}`, {
    mark: 'done',
  });
  const { went, input } = await toldAtDebrief(client.cook);
  const step = went?.steps.find(({ id }) => id === 'example-soup/simmer');
  expect(step).toMatchObject({ status: 'done', minutesLate: 12 });
  expect(went?.steps.find(({ id }) => id === 'example-soup/ladle')).not.toHaveProperty('doneAt');
  expect(went?.probes.map(({ step: about }) => about)).toContain('example-roast/roast');
  expect(input).not.toContain('Robin');
});

test('so is one about a meal known only by its record', async () => {
  const client = await privateClient();
  const record: CookRecord = { ...lunch, id: 'written-up' };
  await client.github.commitElsewhere({ 'cooks/written-up.json': JSON.stringify(record) });
  await env.DB.prepare('DELETE FROM data_head').run();
  expect((await toldAtDebrief('written-up')).went).toEqual({
    zero: '2031-01-05T11:00:00+00:00',
    steps: [
      {
        ...{ id: 'example-soup/simmer', status: 'done' },
        ...{ plannedStart: 65, plannedEnd: 85, startedAt: 68 },
      },
      { id: 'example-soup/ladle', status: 'not-confirmed' },
    ],
    probes: [
      {
        ...{ step: 'example-roast/roast', place: 'thickest part of the thigh', target: 75 },
        ...{
          highest: 19,
          readings: [
            [0, 12.5],
            [10, 19],
          ],
        },
      },
    ],
  });
});

test('a long curve is cut down, with its ends, its highest and when it got there kept', () => {
  const values = Array.from({ length: 200 }, (_, minute) => (minute === 151 ? 70 : minute / 4));
  const [probe] = howItWent({ steps: [], probes: [roast(values)] })?.probes ?? [];
  expect(probe).toMatchObject({ highest: 70, reachedTargetAt: 151 });
  expect(probe?.readings).toHaveLength(config.maxReadingsPerProbe);
  expect(probe?.readings[0]).toEqual([0, 0]);
  expect(probe?.readings.at(-1)).toEqual([199, 49.75]);
});

test('a probe that read nothing says so, and a cook with no times at all has nothing to say', () => {
  const planned = { start: at(0), end: at(30) };
  const step = { id: 'example-roast/roast', text: 'Roast.', status: 'done' as const };
  const went = howItWent({ steps: [{ ...step, planned }], probes: [roast([])] });
  expect(went?.probes[0]).toEqual({
    ...{ step: 'example-roast/roast', place: 'thigh', target: 60, readings: [] },
  });
  expect(howItWent({ steps: [step], probes: [roast([])] })).toBeNull();
});

test('a step done early is late by less than nothing', () => {
  const planned = { start: at(0), end: at(30) };
  const step = { id: 'a/b', text: 'Roast.', status: 'done' as const, planned };
  const went = howItWent({ steps: [{ ...step, actual: { end: at(25) } }], probes: [] });
  expect(went?.steps[0]).toMatchObject({ plannedEnd: 30, doneAt: 25, minutesLate: -5 });
});
