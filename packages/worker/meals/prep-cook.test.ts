/** Starting what is done beforehand, through the same endpoints the screens use. */
import type { CookState, PlanTimeline, SavedPlan, UnpublishedCook } from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { unwrap } from '../live/outcome.ts';
import { cookObject, endCook } from '../store/cooks.ts';
import { marksOnPlan } from '../store/plan-marks.ts';
import { newPlan } from '../test/private.ts';
import { planned } from '../test/cooked.ts';

const MIX = 'example-roast/example-butter/mix';
const BATTER = 'example-batch-puddings/batter';
const BLOCK_STEPS = 9;
const START = '2031-01-05T07:00:00.000Z';
let client: Awaited<ReturnType<typeof planned>>;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(START) });
  client = await planned();
});
afterEach(() => vi.useRealTimers());

const prepPath = (block: string, plan = client.plan) =>
  `/plans/${plan}/prep/${encodeURIComponent(block)}`;
const ask = (block: string, mode = 'home') => client.ask('POST', prepPath(block), { mode });
async function startPrep(block: string, mode = 'home') {
  return (await client.get<{ cook: string }>('POST', prepPath(block), { mode })).cook;
}
const stateOf = (cook: string) => client.get<CookState>('GET', `/cooks/${cook}/state`);
const timeline = () => client.get<PlanTimeline>('GET', `/plans/${client.plan}/timeline`);
const mark = (cook: string, id: string, what = 'done') =>
  client.get<CookState>('POST', `/cooks/${cook}/steps/${encodeURIComponent(id)}`, { mark: what });
const markOnPlan = (id: string, what = 'done') =>
  client.get('POST', `/plans/${client.plan}/steps/${encodeURIComponent(id)}`, { mark: what });
const startMeal = async (mode = 'home', plan = client.plan) =>
  (await client.get<{ id: string }>('POST', '/cooks', { plan, mode })).id;
const isCooking = async () => (await client.ask('GET', '/cooks/active')).status === 200;

test('with nothing cooking, a block starts a cook of its own', async () => {
  const cook = await startPrep(BATTER);
  const state = await stateOf(cook);
  expect(state).toMatchObject({ prepOnly: true, finished: false, mode: 'home', courses: [] });
  expect(state.steps).toHaveLength(BLOCK_STEPS);
  expect(state.steps[0]).toMatchObject({ id: BATTER, start: START });
  expect((await timeline()).started).toEqual({ [BATTER]: { cook, at: START } });
});

test('nothing is started until somebody starts it', async () => {
  expect((await timeline()).started).toEqual({});
});

test('a second block joins the first, and starting one twice changes nothing', async () => {
  const cook = await startPrep(BATTER);
  const { steps } = await stateOf(cook);
  vi.setSystemTime('2031-01-05T07:01:00.000Z');
  expect(await startPrep(BATTER)).toBe(cook);
  expect((await stateOf(cook)).steps.map(({ start }) => start)).toEqual(
    steps.map(({ start }) => start),
  );
  expect(await startPrep(MIX)).toBe(cook);
  expect((await stateOf(cook)).steps).toHaveLength(BLOCK_STEPS + 1);
  expect(Object.keys((await timeline()).started).sort()).toEqual([BATTER, MIX]);
});

test('a block joins the meal if that is already being cooked', async () => {
  const meal = await startMeal();
  const before = await stateOf(meal);
  expect(before.prepOnly).toBe(false);
  expect(await startPrep(MIX)).toBe(meal);
  const after = await stateOf(meal);
  expect(after.steps).toHaveLength(before.steps.length + 1);
  expect(after.prepOnly).toBe(false);
});

test('the meal takes over the cook its prep is running in', async () => {
  const cook = await startPrep(BATTER, 'away');
  await mark(cook, BATTER);
  expect(await startMeal('home')).toBe(cook);
  const state = await stateOf(cook);
  const { timeline: meal } = await timeline();
  expect(state).toMatchObject({ prepOnly: false, mode: 'home' });
  expect(state.steps).toHaveLength(meal.steps.length + BLOCK_STEPS);
  expect(state.steps.find(({ id }) => id === BATTER)?.status).toBe('done');
  expect(state.courses).toHaveLength(2);
  const row = await env.DB.prepare('SELECT mode FROM cooks WHERE id = ?').bind(cook).first();
  expect(row).toEqual({ mode: 'home' });
  expect((await client.ask('POST', '/cooks', { plan: client.plan, mode: 'home' })).status).toBe(
    409,
  );
});

test('another meal being cooked is left alone', async () => {
  const other = await client.get<SavedPlan>('POST', '/plans', { plan: newPlan });
  const cooking = await startMeal('home', other.plan.id);
  const before = await stateOf(cooking);
  expect((await ask(BATTER)).status).toBe(409);
  expect(await stateOf(cooking)).toEqual(before);
  expect((await timeline()).started).toEqual({});
});

test('the prep of one meal keeps another from starting', async () => {
  await startPrep(BATTER);
  const { plan } = await client.get<SavedPlan>('POST', '/plans', { plan: newPlan });
  expect((await client.ask('POST', '/cooks', { plan: plan.id, mode: 'home' })).status).toBe(409);
});

test('a mark made in the cook shows on the plan, and can be taken back', async () => {
  const cook = await startPrep(BATTER);
  await mark(cook, BATTER);
  expect((await timeline()).marks[BATTER]).toMatchObject({ mark: 'done', at: START });
  await mark(cook, BATTER, 'undo');
  expect((await timeline()).marks).toEqual({});
});

test('a mark made on the plan reaches the cook', async () => {
  const cook = await startPrep(BATTER);
  await markOnPlan(BATTER, 'skipped');
  expect((await stateOf(cook)).steps[0]?.status).toBe('skipped');
  expect((await timeline()).marks[BATTER]?.mark).toBe('skipped');
});

test('what is already done is not timed again', async () => {
  await markOnPlan(BATTER);
  const { steps } = await stateOf(await startPrep(BATTER));
  expect(steps).toHaveLength(BLOCK_STEPS - 1);
  expect(steps[0]?.start).toBe(START);
  await markOnPlan(MIX);
  const refused = await ask(MIX);
  expect(refused.status).toBe(409);
  expect(await refused.text()).toContain('already done');
});

test('a cook of nothing but prep ends itself, and nobody is asked about it', async () => {
  const cook = await startPrep(MIX);
  expect(await isCooking()).toBe(true);
  expect(await mark(cook, MIX)).toMatchObject({ finished: true, prepOnly: true });
  expect(await isCooking()).toBe(false);
  const { cooks } = await client.get<{ cooks: UnpublishedCook[] }>('GET', '/cooks/unpublished');
  expect(cooks).toEqual([]);
  expect(await timeline()).toMatchObject({ started: {}, marks: { [MIX]: { mark: 'done' } } });
  const meal = await startMeal();
  expect(meal).not.toBe(cook);
  const { prep } = unwrap(await cookObject(env, meal).history());
  expect(prep.find(({ id }) => id === MIX)?.marked).toMatchObject({ mark: 'done' });
});

test('a whole meal is still offered once it has ended', async () => {
  const cook = await startMeal();
  await client.get('POST', `/cooks/${cook}/finish`, {});
  const { cooks } = await client.get<{ cooks: UnpublishedCook[] }>('GET', '/cooks/unpublished');
  expect(cooks.map(({ id }) => id)).toEqual([cook]);
});

test('a plan deleted meanwhile does not stop the cook', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const cook = await startPrep(MIX);
  await client.ask('DELETE', `/plans/${client.plan}`);
  expect(await mark(cook, MIX)).toMatchObject({ finished: true });
});

test('a block that does not exist starts nothing', async () => {
  expect((await ask('example-batch-puddings/bake.1')).status).toBe(404);
  expect((await client.ask('POST', prepPath(BATTER, 'gone'), { mode: 'home' })).status).toBe(404);
  expect(await isCooking()).toBe(false);
});

test('a mark on an ordinary step is not written to the plan', async () => {
  const cook = await startMeal();
  const [first] = (await stateOf(cook)).steps;
  await mark(cook, first?.id ?? '');
  expect(await marksOnPlan(env, client.plan)).toEqual({});
});

const settle = (cook: string, how: 'confirm' | 'undo', { changes }: CookState) =>
  client.get<CookState>('POST', `/cooks/${cook}/${how}/${changes[0]?.id ?? ''}`);
const markByVoice = async (cook: string, stepId: string) =>
  unwrap(await cookObject(env, cook).mark({ stepId, mark: 'done', by: 'sam', actor: 'assistant' }));

test('undoing what the assistant marked takes the mark off the plan too', async () => {
  const cook = await startPrep(BATTER);
  await settle(cook, 'undo', await markByVoice(cook, BATTER));
  expect((await timeline()).marks).toEqual({});
});

test('prep waits for a person to confirm the last step the assistant marked', async () => {
  const cook = await startPrep(MIX);
  const marked = await markByVoice(cook, MIX);
  expect(marked.finished).toBe(false);
  expect(await settle(cook, 'confirm', marked)).toMatchObject({ finished: true });
  expect(await isCooking()).toBe(false);
});

test('prep ends when undoing a timer leaves nothing to do', async () => {
  const cook = await startPrep(MIX);
  const timer = { text: 'Butter out', minutes: 5, actor: 'assistant' } as const;
  unwrap(await cookObject(env, cook).addTimer(timer));
  const marked = await mark(cook, MIX);
  expect(marked.finished).toBe(false);
  expect(await settle(cook, 'undo', marked)).toMatchObject({ finished: true });
  expect(await isCooking()).toBe(false);
});

test('a move of the prep by voice can still be undone once the meal has joined', async () => {
  const cook = await startPrep(BATTER);
  const before = await stateOf(cook);
  unwrap(await cookObject(env, cook).shift({ minutes: 10, actor: 'assistant' }));
  await startMeal();
  const undone = await settle(cook, 'undo', await stateOf(cook));
  expect(undone.shiftMinutes).toBe(0);
  const startOf = ({ steps }: CookState, id: string) => steps.find((step) => step.id === id)?.start;
  for (const { id, start } of before.steps) expect(startOf(undone, id)).toBe(start);
});

test('nothing can join a cook in the moment it is ending', async () => {
  const cook = await startPrep(MIX);
  const [ended, joined] = await Promise.all([
    mark(cook, MIX),
    client.ask('POST', '/cooks', { plan: client.plan, mode: 'home' }),
  ]);
  const { id } = joined.ok ? await joined.json<{ id: string }>() : { id: null };
  // Either order is fine, but a meal that was started is never ended by its prep.
  if (id === cook) expect((await stateOf(cook)).finished).toBe(false);
  else expect(ended.finished).toBe(true);
});

test('ending a cook twice keeps the first time', async () => {
  const cook = await startMeal();
  const ended = () =>
    env.DB.prepare('SELECT finished_at FROM cooks WHERE id = ?').bind(cook).first('finished_at');
  await endCook(env, { id: cook, prepOnly: false }, 1000);
  await endCook(env, { id: cook, prepOnly: false }, 2000);
  expect(await ended()).toBe(1000);
});
