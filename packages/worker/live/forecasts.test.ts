/** What the probes say reaches the cook: forecasts, new times, alerts and food kept hot. */
import { carryAlerts, type CookState, type Marks } from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { unwrap } from './outcome.ts';
import { seedFor } from './seeds.ts';
import { addActiveCook, cookObject } from '../store/cooks.ts';
import { fakeOutside, freshStore, house, startCook, type Client } from '../test/app.ts';
import { passSeconds, startClock } from '../test/clock.ts';
import { expectShape } from '../test/contracts.ts';

const states = import.meta.glob<CookState>('../../../tests/contracts/i2/states/*.json', {
  import: 'default',
  eager: true,
});

const HEAT = 'example-roast/heat';
const ROAST = 'example-roast/roast';
const REST = 'example-roast/rest';
const SERVE = 'example-roast/serve';

let client: Client;
let begin: number;
beforeEach(async () => {
  fakeOutside();
  startClock();
  await freshStore();
  client = await startCook();
  begin = Date.now();
});
afterEach(() => vi.useRealTimers());

const at = (minutes: number) => new Date(begin + minutes * 60_000).toISOString();
const until = (minutes: number) =>
  passSeconds(client.cook, (begin - Date.now()) / 1000 + minutes * 60);
const step = (state: CookState, id: string) => state.steps.find((item) => item.id === id);
const mark = (id: string, body: object) => client.post(`/steps/${encodeURIComponent(id)}`, body);

/** The house sends what probe 1 reads at this many minutes in. */
async function reads(minutes: number, value: number) {
  await until(minutes);
  const reading = { source: 'probe-1', kind: 'core-temperature', value, at: at(minutes) };
  expect((await house('POST', '/ingest/readings', { readings: [reading] })).status).toBe(204);
}
/** 1.6 degrees a minute: at target after 27 minutes, nine behind the plan. */
async function runLate() {
  await reads(2, 20);
  await reads(7, 28);
  await reads(12, 36);
}

test('a late probe is forecast, moves what waits for it, and says how late the meal is', async () => {
  await runLate();
  const state = await client.state();
  expect(state.probes[0]).toMatchObject({
    ...{ stepId: ROAST, behindMinutes: 9, holdSafety: null, stale: false },
    forecast: { eta: at(27), ratePerMinute: expect.closeTo(1.6) as number, confidence: 'low' },
  });
  expect(step(state, ROAST)).toMatchObject({ status: 'under-way', estimated: true, end: at(27) });
  expect(step(state, REST)).toMatchObject({ status: 'not-started', start: at(27), end: at(32) });
  expect(step(state, SERVE)).toMatchObject({ start: at(32), end: at(34) });
  expect(state).toMatchObject({ behindMinutes: 4, shiftMinutes: 0, problems: [] });
});

test('a device that works the alerts out for itself gets the same ones, with the same ids', async () => {
  const worksOut = (state: CookState) => {
    const marks = state.steps.flatMap(({ id, marked }) => (marked ? [[id, marked]] : []));
    return carryAlerts(state, state.steps, Object.fromEntries(marks) as Marks);
  };
  await client.post('/timers', { text: 'Turn the example bread', minutes: 14 });
  await mark(HEAT, { mark: 'done' });
  for (const minutes of [0, 5, 12, 20]) {
    await until(minutes);
    const state = await client.state();
    expect(state.alerts.length).toBeGreaterThan(0);
    expect(worksOut(state)).toEqual(state.alerts);
  }
});

test('running late then moves the meal once, not twice', async () => {
  await runLate();
  const state = await (await client.post('/shift', { minutes: 10 })).json<CookState>();
  expect(step(state, ROAST)).toMatchObject({ start: at(2), end: at(27) });
  expect(step(state, SERVE)).toMatchObject({ start: at(38), end: at(40) });
  expect(state).toMatchObject({ behindMinutes: 0, courses: [{ serveAt: at(40) }] });
  expect(state.probes[0]?.behindMinutes).toBe(-1);
});

test('a meal ahead of its plan can be moved earlier than its finished rest was meant to end', async () => {
  await reads(10, 60);
  await until(12);
  for (const id of ['example-vegetables/chop', 'example-vegetables/put-on', REST]) {
    await mark(id, { mark: 'done' });
  }
  const state = await (await client.post('/shift', { minutes: -3 })).json<CookState>();
  expect(step(state, 'example-vegetables/steam')).toMatchObject({ start: at(13), end: at(23) });
  expect(step(state, SERVE)).toMatchObject({ start: at(25), end: at(27) });
  expect(step(state, REST)).toMatchObject({ start: at(10), end: at(12) });
  expect(state.behindMinutes).toBe(0);
});

test('what waits for a late probe starts when it gets there', async () => {
  await runLate();
  await reads(27, 45);
  await reads(29, 46);
  expect(step(await client.state(), REST)?.status).toBe('not-started');
  await reads(31, 60);
  expect(step(await client.state(), REST)).toMatchObject({ status: 'under-way', start: at(31) });
});

test('a probe that has got there gives no forecast, even if it cools again', async () => {
  await runLate();
  await reads(27, 60);
  expect((await client.state()).probes[0]?.forecast).toBeNull();
  await reads(28, 59);
  expect((await client.state()).probes[0]).toMatchObject({ value: 59, forecast: null });
});

test('a probe whose step someone has ended gives no forecast', async () => {
  await runLate();
  expect((await client.state()).probes[0]?.forecast).not.toBeNull();
  await mark(ROAST, { mark: 'done' });
  expect((await client.state()).probes[0]?.forecast).toBeNull();
});

test('a probe step starts when it really does, not when it was planned to', async () => {
  await client.put(`/timers/${encodeURIComponent(HEAT)}`, { minutes: 10 });
  await reads(3, 61);
  expect(step(await client.state(), ROAST)).toMatchObject({ status: 'not-started', start: at(10) });
  await reads(11, 20);
  expect(step(await client.state(), ROAST)?.status).toBe('under-way');
});

test('nothing in a cook moves once it has ended', async () => {
  await runLate();
  await client.post('/finish');
  await until(40);
  const { steps } = unwrap(await cookObject(env, client.cook).history());
  expect(steps.find(({ id }) => id === ROAST)?.end).toBe(at(27));
});

test('a probe that goes quiet gives no forecast, and its check comes when it was planned to end', async () => {
  await runLate();
  await until(15);
  expect((await client.state()).probes[0]).toMatchObject({
    ...{ stale: true, forecast: null, behindMinutes: null },
  });
  await until(18);
  const { alerts } = await client.state();
  expect(alerts.find(({ text }) => text.startsWith('Check the temperature'))?.due).toBe(at(18));
});

test.each(['home', 'away'] as const)(
  'a temperature typed in at %s is forecast from until its time passes',
  async (mode) => {
    await client.post('/finish');
    client = await startCook(mode);
    for (const [minutes, value] of [
      [2, 20],
      [7, 28],
      [12, 36],
    ] as const) {
      await until(minutes);
      expect((await client.post('/readings', { probe: 1, value })).status).toBe(200);
    }
    await until(20);
    expect((await client.state()).probes[0]).toMatchObject({
      stale: true,
      typed: true,
      forecast: { eta: at(27) },
    });
    await until(28);
    expect((await client.state()).probes[0]?.forecast).toBeNull();
  },
);

test('a step confirmed late moves the rest, and taking it back puts everything back', async () => {
  const before = (await client.state()).steps.map(({ id, start, end }) => [id, start, end]);
  await until(17);
  await mark('example-vegetables/chop', { mark: 'done' });
  const late = await client.state();
  expect(step(late, SERVE)?.start).toBe(at(29));
  expect(late.behindMinutes).toBe(1);
  await mark('example-vegetables/chop', { mark: 'undo' });
  const after = await client.state();
  expect(after.steps.map(({ id, start, end }) => [id, start, end])).toEqual(before);
});

test('a timer given a new time keeps it, and undoing it gives back the plan', async () => {
  await until(17);
  await client.put(`/timers/${encodeURIComponent('example-vegetables/steam')}`, { minutes: 15 });
  await mark('example-vegetables/put-on', { mark: 'done' });
  const state = await client.state();
  expect(step(state, 'example-vegetables/steam')).toMatchObject({ start: at(16), end: at(32) });
  expect(state.behindMinutes).toBe(4);
});

test('a problem the cook has caused is reported, ready to show', async () => {
  await reads(2, 30);
  await reads(4, 60);
  const { problems } = await client.state();
  expect(problems).toMatchObject([{ kind: 'gap', stepIds: [ROAST], minutes: 2 }]);
  expect(problems[0]?.message).toContain('before it is needed');
});

test('food being kept hot is watched until someone says it is over', async () => {
  await reads(2, 40);
  await reads(18, 61);
  await mark(ROAST, { mark: 'done' });
  await reads(20, 52);
  expect((await client.state()).probes[0]?.holdSafety).toEqual({ state: 'hot' });
  await reads(22, 49);
  const state = await client.state();
  expect(state.rules.hotHolding).toEqual({ minimum: 50 });
  expect(state.probes[0]).toMatchObject({
    forecast: null,
    holdSafety: {
      state: 'dropped',
      since: at(22),
      message: expect.stringContaining('49°C') as string,
    },
  });
  await mark(REST, { mark: 'done' });
  expect((await client.state()).probes[0]?.holdSafety).toBeNull();
});

test('the record of a cook has the times things happened, beside the planned ones', async () => {
  await runLate();
  await reads(25, 60);
  await mark(ROAST, { mark: 'done' });
  await client.post('/finish');
  const { steps, planned } = unwrap(await cookObject(env, client.cook).history());
  expect(steps.find(({ id }) => id === REST)?.start).toBe(at(25));
  expect(planned[REST]?.start).toBe(at(18));
});

test.each(Object.entries(states))(
  'the example state %s is what the server sends',
  async (_file, example) => {
    await reads(2, 20);
    expectShape(await client.state(), example);
  },
);

/** A cook of its own, whose roast is only ready after two minutes at 60 degrees. */
async function startWithHold() {
  await client.post('/finish');
  const now = at(0);
  const seed = await seedFor(env, { plan: 'example', mode: 'home', now });
  const steps = seed.steps.map((one) =>
    one.id === ROAST
      ? {
          ...{ ...one, start: now, after: [] },
          probes: [{ number: 1, label: 'Middle', target: 60, hold: { minimum: 60, minutes: 2 } }],
        }
      : one,
  );
  await addActiveCook(env, seed);
  const cook = cookObject(env, seed.id);
  await cook.start({ ...seed, steps });
  return async () => {
    const state = unwrap(await cook.state());
    return { reachedAt: step(state, ROAST)?.reachedAt, probe: state.probes[0] };
  };
}

test('food that has to stay hot is ready only once it has, and a dip starts it again', async () => {
  const roast = await startWithHold();
  const read = async (minutes: number, value: number) => {
    vi.setSystemTime(begin + minutes * 60_000);
    const reading = { source: 'probe-1', kind: 'core-temperature', value, at: at(minutes) };
    expect((await house('POST', '/ingest/readings', { readings: [reading] })).status).toBe(204);
    return roast();
  };
  for (const minutes of [0, 5, 10, 15]) await read(minutes, 20 + minutes * 2);
  const { reachedAt, probe } = await read(20, 60);
  expect(reachedAt).toBeUndefined();
  expect(probe).toMatchObject({ hold: { minimum: 60, minutes: 2 }, forecast: { eta: at(22) } });
  expect((await read(21, 59)).reachedAt).toBeUndefined();
  expect((await read(22, 60)).reachedAt).toBeUndefined();
  expect((await read(23, 60)).reachedAt).toBeUndefined();
  expect((await read(24, 60)).reachedAt).toBe(at(24));
});
