import type { CookState, LiveStep, ProbeCurves } from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { beforeEach, expect, test } from 'vitest';
import { MINUTE } from '../live/time.ts';
import { seedFor } from '../live/seeds.ts';
import { addActiveCook, cookObject } from '../store/cooks.ts';
import { call, fakeOutside, freshStore, startCook, type Client } from '../test/app.ts';
import { assistantsPage, connect, use, wordsOf } from '../test/voice.ts';

const STEP = 'example-vegetables/chop';
const step = (state: CookState, id: string) => state.steps.find((item) => item.id === id);

let token: string;
let client: Client;
beforeEach(async () => {
  fakeOutside((url) => assistantsPage({ url }));
  await freshStore();
  token = await connect();
  client = await startCook('away');
});

const tell = (name: string, args: object) => use(token, name, args);
const undoOnly = async () => {
  const { changes } = await client.state();
  expect(changes).toHaveLength(1);
  return client.post(`/undo/${changes[0]?.id ?? ''}`);
};

test('a step marked by voice is done by the person who signed in, and can be undone', async () => {
  const said = await tell('mark_step', { id: STEP, mark: 'done' });
  expect(wordsOf(said)).toBe('Marked done: Chop the example vegetables.');
  const marked = step(await client.state(), STEP);
  expect(marked).toMatchObject({
    status: 'done',
    changedBy: 'assistant',
    marked: { mark: 'done', by: 'sam' },
  });
  await undoOnly();
  const undone = step(await client.state(), STEP);
  expect(undone).not.toHaveProperty('marked');
  expect(undone).not.toHaveProperty('changedBy');
});

test("undoing what the assistant did to a step brings back the person's own mark", async () => {
  await client.post(`/steps/${encodeURIComponent(STEP)}`, { mark: 'done', by: 'laura' });
  const before = step(await client.state(), STEP)?.marked;
  await tell('mark_step', { id: STEP, mark: 'undo' });
  await tell('mark_step', { id: STEP, mark: 'skipped' });
  expect(step(await client.state(), STEP)?.marked?.mark).toBe('skipped');
  await undoOnly();
  expect(step(await client.state(), STEP)?.marked).toEqual(before);
});

test('marking what is already marked changes nothing and leaves nothing to confirm', async () => {
  await client.post(`/steps/${encodeURIComponent(STEP)}`, { mark: 'done', by: 'laura' });
  await tell('mark_step', { id: STEP, mark: 'done' });
  const state = await client.state();
  expect(step(state, STEP)?.marked?.by).toBe('laura');
  expect(state.changes).toEqual([]);
});

test("a person marking a step takes over the assistant's mark", async () => {
  await tell('mark_step', { id: STEP, mark: 'done' });
  await client.post(`/steps/${encodeURIComponent(STEP)}`, { mark: 'done' });
  const state = await client.state();
  expect(state.changes).toEqual([]);
  expect(step(state, STEP)?.status).toBe('done');
});

test('undoing a mark puts the step where the schedule has moved to since', async () => {
  const planned = async () =>
    Date.parse(step(await client.state(), 'example-roast/rest')?.start ?? '');
  const before = await planned();
  await tell('mark_step', { id: 'example-roast/rest', mark: 'skipped' });
  await client.post('/shift', { minutes: 10 });
  await undoOnly();
  expect(await planned()).toBe(before + 10 * MINUTE);
});

test('the schedule moves by voice, says what is new, and moves back when undone', async () => {
  const before = await client.state();
  const said = await tell('shift_schedule', { minutes: 10 });
  expect(wordsOf(said)).toContain('Main is now served in 40 minutes.');
  const moved = await client.state();
  expect(moved.shiftMinutes).toBe(10);
  expect(moved.changes).toMatchObject([
    { stepId: null, text: 'Everything not started moved 10 minutes later' },
  ]);
  await undoOnly();
  const after = await client.state();
  expect(after.shiftMinutes).toBe(0);
  expect(after.courses).toEqual(before.courses);
  expect(after.steps.map(({ start }) => start)).toEqual(before.steps.map(({ start }) => start));
});

test('two moves are two changes, and undoing one keeps the other', async () => {
  await tell('shift_schedule', { minutes: 10 });
  await tell('shift_schedule', { minutes: -4 });
  const { changes } = await client.state();
  expect(changes).toHaveLength(2);
  await client.post(`/undo/${changes[0]?.id ?? ''}`);
  const state = await client.state();
  expect(state.shiftMinutes).toBe(-4);
  expect(state.changes).toHaveLength(1);
});

test('a timer is given a new time by voice, and undoing gives the old one back', async () => {
  await client.post('/timers', { text: 'Stir the sauce', minutes: 5 });
  const timer = (await client.state()).steps.find(({ recipeId }) => recipeId === null);
  const id = timer?.id ?? '';
  const said = await tell('change_timer', { id, minutes: 12 });
  expect(wordsOf(said)).toBe('Changed: Stir the sauce, ends in 12 minutes.');
  await undoOnly();
  expect(step(await client.state(), id)?.end).toBe(timer?.end);
});

/** The example, begun now with some of its steps changed. */
async function startWith(change: (step: LiveStep, now: string) => LiveStep) {
  await client.post('/finish');
  const now = new Date().toISOString();
  const seed = await seedFor(env, { plan: 'example', mode: 'away', now });
  const steps = seed.steps.map((one) => change(one, now));
  await addActiveCook(env, seed);
  await cookObject(env, seed.id).start({ ...seed, steps });
  return (method: string, path: string, body?: object) =>
    call(method, `/cooks/${seed.id}${path}`, { token: client.token, body });
}

/** With its roast already in and watched by two probes. */
const startWithTwoProbes = () =>
  startWith((one, now) => {
    const [probe] = one.probes ?? [];
    if (!probe) return one;
    return { ...one, start: now, probes: [probe, { ...probe, number: 2, label: 'Middle' }] };
  });

/** The example's rest is a hold under way, and the vegetables wait for it. */
function holdUnderWay(one: LiveStep, now: string, over: Partial<LiveStep> = {}): LiveStep {
  const from = (minutes: number) => new Date(Date.parse(now) + minutes * MINUTE).toISOString();
  const alone = { ...one, after: [] };
  if (one.id === 'example-roast/rest') {
    return { ...alone, kind: 'hold', start: from(-1), end: from(5), ...over };
  }
  return one.id === STEP
    ? { ...alone, after: ['example-roast/rest'], start: from(5), end: from(8) }
    : { ...alone, start: from(-9), end: from(-8) };
}

test('a move by voice counts a hold under way that now lasts longer', async () => {
  await startWith((one, now) => holdUnderWay(one, now));
  const said = await tell('shift_schedule', { minutes: 10 });
  expect(wordsOf(said)).toContain('Steps with new times: 2.');
});

test('the history of a probe is what the screens plot, for that probe only', async () => {
  const ask = await startWithTwoProbes();
  await ask('POST', '/readings', { probe: 1, value: 21 });
  await ask('POST', '/readings', { probe: 2, value: 35 });
  const { curves } = await (await ask('GET', '/curves')).json<ProbeCurves>();
  expect(curves).toHaveLength(2);
  const { curves: told } = JSON.parse(
    wordsOf(await tell('get_probe_history', { probe: 1 }), 1),
  ) as ProbeCurves;
  expect(told).toEqual(curves.filter(({ number }) => number === 1));
  expect(told[0]?.readings).toMatchObject([{ value: 21 }]);
});

test.each([
  ['mark_step', { id: 'none', mark: 'done' }],
  ['mark_step', { id: STEP, mark: 'eaten' }],
  ['change_timer', { id: 'none', minutes: 5 }],
  ['change_timer', { id: STEP, minutes: 0 }],
  ['shift_schedule', { minutes: 'ten' }],
  ['get_probe_history', { probe: 9 }],
])('%s refuses %j in words, and changes nothing', async (name, args) => {
  const { result } = await tell(name, args);
  expect(result.isError).toBe(true);
  expect(result.content?.[0]?.text).toBeTruthy();
  expect((await client.state()).changes).toEqual([]);
});

test('skipping one searing step by voice does not repeat the warning about another', async () => {
  const [ROAST, REST] = ['example-roast/roast', 'example-roast/rest'];
  await startWith((it) => {
    if (it.id === STEP) return { ...it, after: [], sears: ['first joint'] };
    if (it.id === ROAST) return { ...it, after: [], sears: ['second joint'] };
    const foods = ['first joint', 'second joint'];
    return it.id === REST ? { ...it, after: [STEP, ROAST], foods } : it;
  });
  const warnings = (said: string) => said.split('Sear the food all over now').length - 1;
  expect(warnings(wordsOf(await tell('mark_step', { id: ROAST, mark: 'skipped' })))).toBe(1);
  const said = wordsOf(await tell('mark_step', { id: STEP, mark: 'skipped' }));
  expect(warnings(said)).toBe(1);
  expect(said).toContain('“Chop the example vegetables” was skipped');
});

test('marking a step by voice says nothing of a problem that is not about searing', async () => {
  const HOLD = 'example-roast/rest';
  const ask = await startWith((it, now) => holdUnderWay(it, now, { maxMinutes: 8 }));
  await tell('shift_schedule', { minutes: 10 });
  const { problems } = await (await ask('GET', '/state')).json<CookState>();
  const found = problems.find(({ stepIds }) => stepIds[0] === HOLD);
  expect(found?.kind).toBe('hold-too-long');
  const said = wordsOf(await tell('mark_step', { id: HOLD, mark: 'undo' }));
  expect(said).not.toContain(found?.message);
});

test('skipping a searing step by voice says what is no longer safe, until it is taken back', async () => {
  const FOOD = 'example-whole-joint';
  const ask = await startWith((one) => {
    if (one.id === STEP) return { ...one, after: [], sears: [FOOD] };
    return one.id === 'example-roast/roast' ? { ...one, after: [STEP], foods: [FOOD] } : one;
  });
  const unsafe = async () =>
    (await (await ask('GET', '/state')).json<CookState>()).problems.filter(
      ({ kind }) => kind === 'not-seared',
    );
  const said = wordsOf(await tell('mark_step', { id: STEP, mark: 'skipped' }));
  expect(said).toContain('Marked skipped');
  expect(said).toContain('Sear the food all over now');
  expect(await unsafe()).toHaveLength(1);
  expect(wordsOf(await tell('mark_step', { id: STEP, mark: 'done' }))).not.toContain('Sear');
  expect(await unsafe()).toEqual([]);
});
