/** A person's own notes on a recipe they are adding: what the model is told, and what is kept. */
import { env } from 'cloudflare:workers';
import type { Draft, JpegImage, Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test, vi } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { call, freshStore, signIn } from '../test/app.ts';
import { fakeGitHub } from '../test/github.ts';
import { jpeg } from '../test/jpeg.ts';
import { scriptedModel, toldTo, type ScriptedModel } from '../test/model.ts';
import { household } from '../test/private.ts';
import { runJob } from './run.ts';

const LINK = 'https://recipes.example.test/soup';
const PAGE = '<title>Leek soup</title><p>Slice three leeks.</p>';

let token: string;
beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const github = await fakeGitHub();
  github.elsewhere = () => new Response(PAGE, { headers: { 'Content-Type': 'text/html' } });
  await freshStore();
  ({ token } = await signIn());
});

const { 'example-soup': written = {} as Recipe } = recipes;
const soup: Recipe = { ...written, id: 'new-soup', name: 'New soup' };
const answerWith = (recipe: object, flags: object[] = []) => ({ recipe, parts: [], flags });

interface Sent {
  text?: string;
  link?: string;
  notes?: string;
  images?: JpegImage[];
}
const capture = (model: ScriptedModel, { text = '', link, notes, ...photos }: Sent) =>
  runJob(env, model, { job: 'capture', text, context: { link, notes }, ...photos }, 'sam');
const kept = async (id: string | undefined): Promise<Draft> =>
  (await call('GET', `/drafts/${id}`, { token })).json();

test('a person’s notes go to the model whichever way the recipe comes, and stay with the draft', async () => {
  const notes = 'We halve the sugar.';
  const flags = [{ path: 'ingredients/leeks', text: 'Your note: the page said 3.' }];
  const ways: Sent[] = [
    { link: LINK },
    { text: 'Leek soup.' },
    { images: [{ type: 'image/jpeg', data: jpeg([]).toBase64() }] },
  ];
  for (const way of ways) {
    const model = scriptedModel(answerWith(soup, flags));
    const { draft } = await capture(model, { ...way, notes });
    expect(toldTo(model).facts['notes']).toBe(notes);
    const made = await kept(draft?.id);
    expect(made.source?.notes).toBe(notes);
    expect(made.flags).toEqual(flags);
  }
  // With none, the model is told nothing about notes and the draft holds none.
  const model = scriptedModel(answerWith(soup));
  const { draft } = await capture(model, { text: 'Leek soup.' });
  expect(toldTo(model).facts).not.toHaveProperty('notes');
  expect((await kept(draft?.id)).source).toEqual({ text: 'Leek soup.' });
});

test('notes alone are not a recipe, and over-long ones are refused', async () => {
  const model = scriptedModel(answerWith(soup));
  await expect(capture(model, { notes: 'Less salt.' })).rejects.toMatchObject({ code: 'invalid' });
  const body = { job: 'capture', text: 'Soup.', context: { notes: 'x'.repeat(4001) } };
  expect((await call('POST', '/assistant', { token, body })).status).toBe(422);
});

test('a name from People in the notes is hidden from the model, and its stand-in is refused', async () => {
  const body = { revision: 0, household };
  expect((await call('PUT', '/private/people', { token, body })).ok).toBe(true);
  const sent = { text: 'Leek soup.', notes: 'Robin likes less salt.' };
  const model = scriptedModel(answerWith(soup));
  const { draft } = await capture(model, sent);
  const told = String(toldTo(model).facts['notes']);
  expect(told).not.toContain('Robin');
  expect(told).toContain('likes less salt.');
  // The person still sees their own words on the draft, which is private.
  expect((await kept(draft?.id)).source?.notes).toBe(sent.notes);

  const [standIn = ''] = told.split(' ');
  const repeats = scriptedModel(
    answerWith({ ...soup, summary: `${standIn} likes it.` }),
    answerWith(soup),
  );
  // Different words, because the same thing sent twice is led to the first draft.
  await capture(repeats, { ...sent, text: 'Leek soup again.' });
  expect(repeats.asked).toHaveLength(2);
});

test('a name from People that a note brought into the recipe is pointed out', async () => {
  const body = { revision: 0, household };
  expect((await call('PUT', '/private/people', { token, body })).ok).toBe(true);
  const named = { ...soup, summary: 'Robin likes it with less salt.' };
  const sent = { text: 'Leek soup.', notes: 'Robin likes less salt.' };
  const first = await capture(scriptedModel(answerWith(named)), sent);
  const { flags } = await kept(first.draft?.id);
  expect(flags).toContainEqual({
    path: 'name',
    text: expect.stringContaining('name that is in People') as string,
  });
  // Without notes nothing private is looked up, so a recipe from a page is left as it was read.
  const other = scriptedModel(answerWith({ ...named, id: 'other-soup' }));
  const second = await capture(other, { text: 'Leek soup.' });
  expect((await kept(second.draft?.id)).flags).toEqual([]);
});
