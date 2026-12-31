import type {
  CountedSavedPlan,
  Kitchen,
  PlanShopping,
  PlanTimeline,
  SavedPlan,
} from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { plannedTimeline } from '../meals/timeline.ts';
import {
  coming,
  household,
  kitchen,
  newPlan,
  privateClient,
  type PrivateClient,
  withVisitors,
} from '../test/private.ts';

const CARROTS = 'example-steamed-carrots';
let client: PrivateClient;
let saved: SavedPlan;
let at: string;
beforeEach(async () => {
  client = await privateClient();
  saved = await client.get<SavedPlan>('POST', '/plans', { plan: newPlan });
  at = `/plans/${saved.plan.id}`;
});
afterEach(() => vi.useRealTimers());

const change = (plan: object, revision = 1) =>
  client.ask('PUT', at, { revision, plan: { ...saved.plan, ...plan } });
const addPeople = (people = household) =>
  client.get('PUT', '/private/people', { revision: 0, household: people });
const invite = (who: object, revision = 1) =>
  client.get<CountedSavedPlan>('PUT', `${at}/coming`, { revision, coming: who });
const timeline = () => client.get<PlanTimeline>('GET', `${at}/timeline`);

test('a new plan is given its own id, and is otherwise kept as sent', async () => {
  const { id, ...rest } = saved.plan;
  expect(id).toMatch(/^example-lunch-2031-01-05-[0-9a-f-]{36}$/);
  expect(rest).toEqual(newPlan);
  expect(saved).toMatchObject({ v: 1, revision: 1, coming: null });
  const other = await client.get<SavedPlan>('POST', '/plans', { plan: { ...newPlan, id } });
  expect(other.plan.id).not.toBe(id);
});

test('plans are listed soonest first, and each can be read and removed', async () => {
  const sooner = await client.get<SavedPlan>('POST', '/plans', {
    plan: {
      ...newPlan,
      date: '2030-01-05',
      courses: newPlan.courses.map((course) => ({
        ...course,
        serveAt: course.serveAt.replace(newPlan.date, '2030-01-05'),
      })),
    },
  });
  const { plans } = await client.get<{ plans: SavedPlan[] }>('GET', '/plans');
  expect(plans.map(({ plan }) => plan.id)).toEqual([sooner.plan.id, saved.plan.id]);
  expect(await client.get('GET', at)).toEqual(saved);
  expect((await client.ask('DELETE', at)).status).toBe(204);
  expect((await client.ask('GET', at)).status).toBe(404);
  expect((await client.ask('DELETE', at)).status).toBe(404);
});

test('a change is saved once, and an old copy cannot overwrite it', async () => {
  expect((await change({ name: 'Lunch' })).status).toBe(200);
  expect((await change({ name: 'Older' })).status).toBe(409);
  expect(await client.get('GET', at)).toMatchObject({ revision: 2, plan: { name: 'Lunch' } });
});

const roastTarget = (value: number) => ({
  adaptations: [
    { recipe: 'example-roast', path: 'steps/roast/probes/0/target', value, reason: 'Invented' },
  ],
});

const checkedAt = (target: number) => ({
  adaptations: [
    {
      ...{ recipe: 'example-roast', path: 'steps/crisp/probes', reason: 'Invented' },
      value: [{ place: 'middle', target, food: 'example-bird' }],
    },
  ],
});

test('a food is held to the food-safety table when a plan names it', async () => {
  expect((await change(checkedAt(69))).status).toBe(422);
  expect((await change(checkedAt(70))).status).toBe(200);
  // Without the table neither could be worked out, because the food could not be checked.
  expect((await client.ask('GET', `${at}/shopping`)).status).toBe(200);
  expect((await client.ask('GET', `${at}/timeline`)).status).toBe(200);
});

test.each<[string, object, string]>([
  [
    'a dish that does not exist',
    { courses: [{ ...newPlan.courses[0], dishes: ['gone'] }] },
    'gone',
  ],
  ['a menu that does not exist', { menu: 'gone' }, 'no menu "gone"'],
  ['nobody eating', { headCount: 0 }, ''],
  ['the names of who is coming', { people: ['Robin'] }, ''],
  ['an unsafe temperature', roastTarget(40), 'minimum'],
])('a plan with %s is refused, new or changed', async (_, wrong, says) => {
  const added = await client.ask('POST', '/plans', { plan: { ...newPlan, ...wrong } });
  const changed = await change(wrong);
  for (const response of [added, changed]) {
    expect(response.status).toBe(422);
    const { error } = await response.json<{ error: { details: { message: string }[] } }>();
    expect(error.details.map(({ message }) => message).join()).toContain(says);
  }
  expect(await client.get('GET', at)).toEqual(saved);
});

test('a plan cannot be saved under another id, and saving never creates one', async () => {
  expect((await change({ id: 'other' })).status).toBe(422);
  const body = { revision: 0, plan: { ...saved.plan, id: 'other' } };
  expect((await client.ask('PUT', '/plans/other', body)).status).toBe(404);
});

test('saying who is coming sets the head count and the options, and is kept apart', async () => {
  await addPeople();
  const counted = await invite(coming);
  expect(counted).toMatchObject({
    revision: 2,
    coming,
    plan: { headCount: 6, choices: { [CARROTS]: { doneness: { crunchy: 4, soft: 2 } } } },
  });
  expect(counted.undecided).toHaveLength(2);
  expect(JSON.stringify(counted.plan)).not.toMatch(/robin|hill-walkers/i);
  const { undecided, ...kept } = counted;
  expect(undecided).toBeDefined();
  expect(await client.get('GET', at)).toEqual(kept);
});

test('who is coming needs a list of people, and people who are on it', async () => {
  const ask = (who: object, revision = 1) =>
    client.ask('PUT', `${at}/coming`, { revision, coming: who });
  expect((await ask(coming)).status).toBe(409);
  await addPeople();
  expect((await ask({ ids: ['gone'], others: 0 })).status).toBe(422);
  expect((await ask({ ids: [], others: 0 })).status).toBe(422);
  expect((await ask(coming, 7)).status).toBe(409);
  expect((await ask(coming)).status).toBe(200);
});

test('a choice the plan leaves open later is counted from who is coming', async () => {
  await addPeople();
  const { plan } = await invite(coming);
  const open: Partial<typeof plan> = { ...plan };
  delete open.choices;
  const body = { revision: 2, plan: open };
  const { plan: filled, coming: still } = await client.get<SavedPlan>('PUT', at, body);
  expect(filled.choices?.[CARROTS]?.['doneness']).toEqual({ crunchy: 4, soft: 2 });
  expect(still).toEqual(coming);
});

test('the timeline uses the home kitchen, as somebody changed it, and only at home', async () => {
  expect((await timeline()).kitchen).toBe('home');
  const named: Kitchen = {
    ...kitchen,
    equipment: kitchen.equipment.map((piece) => ({ ...piece, notes: 'Private' })),
  };
  await client.get('PUT', '/private/kitchen', { revision: 0, kitchen: named });
  const home = await timeline();
  expect(home.kitchen).toBe('home');
  expect(home.timeline.steps.length).toBeGreaterThan(0);
  expect(home.equipmentLabels).toMatchObject({ steamer: 'Steamer' });
  expect(JSON.stringify(home)).not.toContain('Private');
  await change({ kitchen: 'away' });
  expect((await timeline()).kitchen).toBe('generic');
});

test('a meal still to come can be too late to start; one already eaten is not', async () => {
  const tooLate = async () =>
    (await timeline()).clashes.some(({ kind }) => kind === 'already-passed');
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2031-01-05T13:00:00Z') });
  expect(await tooLate()).toBe(true);
  vi.setSystemTime(new Date('2031-01-06T13:00:00Z'));
  expect(await tooLate()).toBe(false);
});

test('needs are on every timeline, for whoever usually eats here until somebody is picked', async () => {
  expect((await timeline()).needs).toEqual([]);
  await addPeople();
  const whose = async () => new Set((await timeline()).needs.map(({ who }) => who));
  expect(await whose()).toEqual(new Set(['robin', 'book-club']));
  await invite({ ids: ['ash'], others: 0 });
  expect(await whose()).toEqual(new Set());
  // What the menu page sends once the last name is unpicked: only how many.
  await invite({ ids: [], others: 4 }, 2);
  expect(await whose()).toEqual(new Set(['robin', 'book-club']));
  await client.get('PUT', '/private/people', { revision: 1, household: withVisitors });
  expect(await whose()).toEqual(new Set());
  await invite({ ids: ['robin'], others: 0 }, 3);
  expect(await whose()).toEqual(new Set(['robin']));
});

test('a cook starts from the timeline and the commit of each recipe in it', async () => {
  const planned = await plannedTimeline(env, saved.plan.id, 'home');
  expect(planned.plan).toEqual(saved.plan);
  expect(planned.timeline.steps).toEqual((await timeline()).timeline.steps);
  expect(Object.keys(planned.pins)).toContain(CARROTS);
  await expect(plannedTimeline(env, 'gone', 'home')).rejects.toMatchObject({ code: 'not-found' });
});

test('what someone already has stays said when the plan is rebuilt', async () => {
  const list = async () => (await client.get<PlanShopping>('GET', `${at}/shopping`)).lines;
  const [first, second] = await list();
  expect(first?.have).toBe(false);
  const tick = (id = '', have = true) => client.ask('PUT', `${at}/shopping/${id}`, { have });
  const both = await Promise.all([tick(first?.id), tick(second?.id)]);
  expect(both.map(({ status }) => status)).toEqual([204, 204]);
  await tick(first?.id);
  expect((await change({ headCount: 12 })).status).toBe(200);
  const had = (await list()).filter(({ have }) => have).map(({ id }) => id);
  expect(had).toEqual([first?.id, second?.id]);
  await tick(first?.id, false);
  expect((await list())[0]?.have).toBe(false);
});

test('a removed plan leaves no shopping behind', async () => {
  await client.ask('PUT', `${at}/shopping/anything`, { have: true });
  await client.ask('DELETE', at);
  const { results } = await env.DB.prepare('SELECT * FROM plan_shopping').all();
  expect(results).toEqual([]);
  expect((await client.ask('PUT', `${at}/shopping/anything`, { have: true })).status).toBe(404);
});

test('a recipe that has changed since can stop a plan working, and says why', async () => {
  const soup = client.github.json<object>('recipes/example-soup.json');
  await client.github.commitElsewhere({
    'recipes/example-soup.json': JSON.stringify({ ...soup, parts: [{ recipe: 'gone' }] }),
  });
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 86_400_000 });
  for (const what of ['timeline', 'shopping']) {
    expect((await client.ask('GET', `${at}/${what}`)).status).toBe(422);
  }
  expect((await client.ask('GET', at)).status).toBe(200);
});

test('nothing private is ever sent to the data repository', async () => {
  await addPeople();
  await client.get('PUT', '/private/kitchen', { revision: 0, kitchen });
  await invite(coming);
  expect(client.github.asked.filter((what) => !what.startsWith('GET'))).toEqual([]);
});

const MIX = 'example-roast/example-butter/mix';
const mark = (body: object, step = MIX) =>
  client.ask('POST', `${at}/steps/${encodeURIComponent(step)}`, body);
const marksNow = async () => (await client.get<PlanTimeline>('GET', `${at}/timeline`)).marks;

test('a step for the day before is marked once, keeps its time, and can be undone', async () => {
  expect(await marksNow()).toEqual({});
  expect((await mark({ mark: 'done' })).status).toBe(200);
  const first = await marksNow();
  expect(first[MIX]).toMatchObject({ mark: 'done', by: 'shared' });
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000 });
  await mark({ mark: 'done' });
  expect(await marksNow()).toEqual(first);
  await mark({ mark: 'skipped' });
  expect((await marksNow())[MIX]).toMatchObject({ mark: 'skipped' });
  vi.useRealTimers();
  expect(await (await mark({ mark: 'undo' })).json()).toMatchObject({ marks: {} });
  expect(await marksNow()).toEqual({});
});

test('what was done beforehand stays done when the plan changes', async () => {
  await mark({ mark: 'done' });
  expect((await change({ headCount: 6 })).status).toBe(200);
  expect(Object.keys(await marksNow())).toEqual([MIX]);
});

test('a timed step cannot be marked on the plan', async () => {
  expect((await mark({ mark: 'done' }, 'example-roast/prep')).status).toBe(404);
  expect(await marksNow()).toEqual({});
});
