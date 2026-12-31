/** What each job may be told, and that nothing it answers with is applied by itself. */
import { env } from 'cloudflare:workers';
import type { Proposal, SavedPlan } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { scriptedModel, toldTo, type ScriptedModel } from '../test/model.ts';
import { household, newPlan, withVisitors } from '../test/private.ts';
import { runJob, type AskedJob } from './run.ts';

let client: CookedClient;
beforeEach(async () => {
  client = await cooking();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.useRealTimers());

const run = (model: ScriptedModel, asked: AskedJob) => runJob(env, model, asked, 'sam');
const adjust = (model: ScriptedModel) =>
  run(model, { job: 'adjust', text: 'Crisp it for longer.', context: { plan: client.plan } });
const debrief = (model: ScriptedModel) =>
  run(model, { job: 'debrief', text: 'The skin was pale.', context: { cook: client.cook } });
const prefer = (model: ScriptedModel, text = 'Robin likes carrots soft.') =>
  run(model, { job: 'preference', text });
const addPeople = () => client.get('PUT', '/private/people', { revision: 0, household });
const plan = () => client.get<SavedPlan>('GET', `/plans/${client.plan}`);

const crisper = {
  recipe: 'example-roast',
  path: 'steps/crisp/minutes',
  value: 20,
  reason: 'So the skin crisps.',
};
const soft = { who: 'person-3', kind: 'vegetable-doneness', option: 'soft' };

test('adjusting proposes a change to the meal, against what the meal has now', async () => {
  const before = await plan();
  const { proposals } = await adjust(scriptedModel({ changes: [crisper] }));
  expect(proposals).toEqual([
    expect.objectContaining({
      kind: 'meal',
      status: 'waiting',
      plan: client.plan,
      before: '15 minutes',
      after: '20 minutes',
      reason: crisper.reason,
    }),
  ]);
  expect(await plan()).toEqual(before);
});

test('adjusting is told what people need, and never who needs it', async () => {
  await addPeople();
  const model = scriptedModel({ changes: [], answer: 'It is fine as it is.' });
  expect(await adjust(model)).toEqual({ proposals: [], answer: 'It is fine as it is.' });
  expect(toldTo(model).facts).toMatchObject({ mustAvoid: ['celery'], mustSuit: ['vegetarian'] });
  const sent = JSON.stringify(model.asked);
  for (const { id, name } of [...household.people, ...household.groups]) {
    expect(sent).not.toMatch(new RegExp(`\\b${name}\\b`));
    expect(sent).not.toContain(`"${id}"`);
  }
});

test('adjusting leaves out the needs of a visitor nobody has picked', async () => {
  await client.get('PUT', '/private/people', { revision: 0, household: withVisitors });
  const model = scriptedModel({ changes: [], answer: 'It is fine as it is.' });
  await adjust(model);
  expect(toldTo(model).facts).toMatchObject({ mustAvoid: [], mustSuit: [] });
});

test('adjusting is told nothing a person wrote about the meal, and not who said what', async () => {
  await addPeople();
  const secret = 'Ash is off sweet things';
  const named = await client.get<SavedPlan>('POST', '/plans', {
    plan: {
      ...newPlan,
      name: secret,
      courses: newPlan.courses.map((course) => ({ ...course, name: secret })),
      extraRows: [{ id: 'note', text: secret, minutes: 5, anchor: { to: 'morning' } }],
      adaptations: [{ ...crisper, reason: secret }],
    },
  });
  const target = { level: 'recipe', id: 'example-soup' };
  const said = { by: 'sam', target, text: 'Ash found it salty.', verdict: 'change' };
  await client.ask('POST', `/cooks/${client.cook}/feedback`, said);
  const model = scriptedModel({ changes: [] });
  const context = { plan: named.plan.id };
  await run(model, { job: 'adjust', text: 'Less salt.', context });
  const { recipe, path, value } = crisper;
  expect(toldTo(model).facts).toMatchObject({
    meal: { changes: [{ recipe, path, value }] },
    feedback: [{ about: 'example-soup', verdict: 'change', text: 'person-4 found it salty.' }],
  });
  expect(model.asked[0]?.input).not.toMatch(/Ash|sweet|"sam"/);
});

test('a debrief is told what was different at the meal, and not why', async () => {
  const model = scriptedModel({ feedback: [], changes: [] });
  await debrief(model);
  const [change] = toldTo(model).facts['changesForThisMeal'] as object[];
  expect(change).toEqual({ recipe: 'example-roast', path: 'steps/crisp/minutes', value: 15 });
});

test('one bad change means none of them is kept', async () => {
  const bad = { ...crisper, path: 'steps/none/minutes' };
  const model = scriptedModel({ changes: [crisper, bad] }, { changes: [crisper, bad] });
  await expect(adjust(model)).rejects.toMatchObject({ code: 'unavailable' });
  expect(toldTo(model, 1).lastAnswerWasRefusedBecause?.[0]?.path).toMatch(/^changes\/1/);
  expect(await client.get('GET', '/proposals')).toMatchObject({ proposals: [] });
});

test('a debrief becomes feedback and recipe changes that all wait', async () => {
  const said = { target: { level: 'step', id: 'example-roast/crisp' }, text: 'Pale.' };
  const model = scriptedModel({
    feedback: [{ ...said, verdict: 'change' }],
    changes: [crisper],
  });
  const { proposals = [] } = await debrief(model);
  expect(proposals.map(({ kind, status, cook }) => [kind, status, cook])).toEqual([
    ['feedback', 'waiting', client.cook],
    ['recipe', 'waiting', client.cook],
  ]);
  expect(proposals[1]?.before).toBe('10 minutes');
  expect(await client.get('GET', '/feedback')).toMatchObject({ feedback: [] });
  expect(client.github.message()).toBe('Elsewhere');
});

test('a debrief about something that was not cooked is refused', async () => {
  const elsewhere = { level: 'recipe', id: 'not-cooked' };
  const answer = { feedback: [{ target: elsewhere, text: 'Nice.', verdict: 'keep' }], changes: [] };
  await expect(debrief(scriptedModel(answer, answer))).rejects.toMatchObject({
    code: 'unavailable',
  });
});

test('a preference is worked out without the model hearing a name', async () => {
  await addPeople();
  const model = scriptedModel({ preferences: [soft] });
  const { proposals } = await prefer(model);
  expect(toldTo(model).person).toBe('person-3 likes carrots soft.');
  expect(JSON.stringify(model.asked)).not.toMatch(/robin/i);
  expect(proposals?.[0]).toMatchObject({ kind: 'preference', target: null, status: 'waiting' });
  expect(proposals?.[0]?.title).toMatch(/^Robin: /);
  expect(await client.get('GET', '/private/people')).toMatchObject({ household });
});

test('a preference about nobody listed, or a choice no recipe has, is refused', async () => {
  await addPeople();
  const answer = {
    preferences: [
      { ...soft, who: 'person-9' },
      { ...soft, option: 'burnt' },
    ],
  };
  const model = scriptedModel(answer, answer);
  await expect(prefer(model)).rejects.toMatchObject({ code: 'unavailable' });
  const paths = toldTo(model, 1).lastAnswerWasRefusedBecause?.map(({ path }) => path);
  expect(paths).toEqual(['preferences/0', 'preferences/1']);
});

const ask = (model: ScriptedModel, step: string) =>
  run(model, { job: 'ask-step', text: 'When?', context: { plan: client.plan, step } });

test('a question about a step is told that step, as this meal has it', async () => {
  const model = scriptedModel({ answer: 'When it is golden.' });
  expect(await ask(model, 'example-roast/crisp')).toEqual({ answer: 'When it is golden.' });
  expect(toldTo(model).facts).toMatchObject({ step: { id: 'crisp', minutes: 15 } });
});

test('a question about a step while cooking uses the meal being cooked', async () => {
  const model = scriptedModel({ answer: 'Soon.' });
  const context = { cook: client.cook, step: 'example-roast/crisp' };
  await run(model, { job: 'ask-step', text: 'When?', context });
  expect(toldTo(model).facts).toMatchObject({ step: { minutes: 15 } });
});

test('a question about a step of a part, or of one batch, finds it', async () => {
  const model = scriptedModel({ answer: 'Yes.' }, { answer: 'Yes.' });
  await ask(model, 'example-roast/example-butter/mix');
  expect(toldTo(model).facts).toMatchObject({ recipe: { id: 'example-butter' } });
  const batched = recipes['example-batch-puddings']?.steps.find(({ repeat }) => repeat);
  await ask(model, `example-batch-puddings/${batched?.id}.2`);
  expect(toldTo(model, 1).facts).toMatchObject({ step: { id: batched?.id } });
});

test('a question about a step is told what is known of allergens, not what is claimed', async () => {
  const claims = { ...recipes['example-roast'], diet: ['gluten-free'], checkedFree: ['gluten'] };
  const file = { 'recipes/example-roast.json': JSON.stringify(claims) };
  await client.github.commitElsewhere(file);
  await env.DB.prepare('DELETE FROM data_head').run();
  const model = scriptedModel({ answer: 'Nobody has checked.' });
  await ask(model, 'example-roast/crisp');
  const { recipe } = toldTo(model).facts as { recipe: object };
  // The butter that is part of it has not been checked.
  expect(recipe).toMatchObject({ diet: [], allergens: [{ status: 'unchecked' }] });
  expect(recipe).not.toHaveProperty('checkedFree');
});

test('a question about no step is not found, and the model is not asked', async () => {
  const model = scriptedModel();
  await expect(ask(model, 'example-roast/none')).rejects.toMatchObject({ code: 'not-found' });
  expect(model.asked).toHaveLength(0);
});

test('whatever a job answers, nothing outside drafts and proposals changes', async () => {
  await addPeople();
  const { head } = client.github;
  const kept = () =>
    Promise.all(['/feedback', '/hearts', '/private/people'].map((at) => client.get('GET', at)));
  const before = [await plan(), ...(await kept())];
  await adjust(scriptedModel({ changes: [crisper] }));
  await debrief(scriptedModel({ feedback: [], changes: [crisper] }));
  await prefer(scriptedModel({ preferences: [soft] }));
  expect([await plan(), ...(await kept())]).toEqual(before);
  expect(client.github.head).toBe(head);
  const { proposals } = await client.get<{ proposals: Proposal[] }>('GET', '/proposals');
  expect(proposals.map(({ status }) => status)).toEqual(['waiting', 'waiting', 'waiting']);
});
