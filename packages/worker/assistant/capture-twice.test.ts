/** The same photo, link or words sent again: one draft, not two. */
import { env } from 'cloudflare:workers';
import type { DraftContent, Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test, vi } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { call, freshStore, signIn } from '../test/app.ts';
import { fakeGitHub } from '../test/github.ts';
import { scriptedModel, type ScriptedModel } from '../test/model.ts';
import { runJob } from './run.ts';

let token: string;
beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.useRealTimers();
  await fakeGitHub();
  await freshStore();
  ({ token } = await signIn());
});

const { 'example-soup': written = {} as Recipe } = recipes;
const soup = (id: string) => ({ recipe: { ...written, id, name: id }, parts: [], flags: [] });
const SENT = { text: 'Leek soup.', notes: 'Less salt.' };

const capture = (model: ScriptedModel, { text, notes } = SENT) =>
  runJob(env, model, { job: 'capture', text, context: { notes } }, 'sam');
const drafts = async () =>
  (await (await call('GET', '/drafts', { token })).json<{ drafts: unknown[] }>()).drafts;

test('the same thing sent again leads to the draft that waits, and the model is not asked', async () => {
  const model = scriptedModel(soup('first-soup'), soup('second-soup'));
  const first = await capture(model);
  const again = await capture(model);
  expect(again.draft?.id).toBe(first.draft?.id);
  expect(model.asked).toHaveLength(1);
  expect(await drafts()).toHaveLength(1);
});

test('other words, or other notes, are read as another recipe', async () => {
  const model = scriptedModel(soup('first-soup'), soup('second-soup'), soup('third-soup'));
  await capture(model);
  await capture(model, { ...SENT, notes: 'More salt.' });
  await capture(model, { ...SENT, text: 'Leek soup, thicker.' });
  expect(model.asked).toHaveLength(3);
  expect(await drafts()).toHaveLength(3);
});

test('once its draft is thrown away, the same thing is read afresh', async () => {
  const model = scriptedModel(soup('first-soup'), soup('second-soup'));
  const first = await capture(model);
  const gone = await call('POST', `/drafts/${first.draft?.id}/reject`, { token });
  expect(gone.status).toBe(204);
  const fresh = await capture(model);
  expect(fresh.draft?.id).not.toBe(first.draft?.id);
  expect(model.asked).toHaveLength(2);
});

test('sent again while the first is still being read, it is told to wait, and no second draft is made', async () => {
  let finish = (): void => undefined;
  const slow = scriptedModel(soup('first-soup'));
  const ask = slow.ask.bind(slow);
  slow.ask = async (...given) => {
    await new Promise<void>((resolve) => (finish = resolve));
    return ask(...given);
  };
  const first = capture(slow);
  await vi.waitFor(() => expect(finish).not.toBe(undefined));
  await new Promise((resolve) => setTimeout(resolve, 50));
  await expect(capture(scriptedModel(soup('second-soup')))).rejects.toMatchObject({
    code: 'conflict',
  });
  finish();
  const made = await first;
  expect(await drafts()).toHaveLength(1);
  // And now the same thing leads to it.
  expect((await capture(scriptedModel())).draft?.id).toBe(made.draft?.id);
});

test('a reading that failed can be sent again at once', async () => {
  const model = scriptedModel(new Error('The model is down.'), soup('first-soup'));
  await expect(capture(model)).rejects.toBeDefined();
  expect((await capture(model)).draft).toBeDefined();
});

test('once its draft is saved, the same thing is read afresh', async () => {
  const model = scriptedModel(soup('first-soup'), soup('second-soup'));
  const first = await capture(model);
  const path = `/drafts/${first.draft?.id}`;
  const { recipe, parts } = await (await call('GET', path, { token })).json<DraftContent>();
  const saved = await call('POST', `${path}/confirm`, { token, body: { recipe, parts } });
  expect(saved.status).toBe(201);
  const fresh = await capture(model);
  expect(fresh.draft?.id).not.toBe(first.draft?.id);
  expect(model.asked).toHaveLength(2);
});

test('a reading that was stopped part-way is given up once it has been silent for a minute', async () => {
  const model = scriptedModel(soup('first-soup'), soup('second-soup'));
  const first = await capture(model);
  // As if the Worker had been stopped: the row is there with no draft, and nothing refreshes it.
  const silentFor = (seconds: number) =>
    env.DB.batch([
      env.DB.prepare('DELETE FROM drafts'),
      env.DB.prepare('UPDATE readings SET draft = NULL, started_at = ?').bind(
        Date.now() - seconds * 1000,
      ),
    ]);
  await silentFor(30);
  await expect(capture(model)).rejects.toMatchObject({ code: 'conflict' });
  await silentFor(90);
  const second = await capture(model);
  expect(second.draft?.id).not.toBe(first.draft?.id);
  expect(model.asked).toHaveLength(2);
});

test('a reading that is still going says so, however long it takes', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  let finish = (): void => undefined;
  const slow = scriptedModel(soup('first-soup'));
  const ask = slow.ask.bind(slow);
  slow.ask = async (...given) => {
    await new Promise<void>((resolve) => (finish = resolve));
    return ask(...given);
  };
  const first = capture(slow);
  const seen = async () =>
    (await env.DB.prepare('SELECT started_at AS at FROM readings').first<{ at: number }>())?.at;
  await vi.waitFor(async () => expect(await seen()).toBeDefined());
  const began = (await seen()) ?? 0;
  // Five minutes on, well past the minute after which a silent one is given up.
  await vi.advanceTimersByTimeAsync(300_000);
  await vi.waitFor(async () => expect(await seen()).toBeGreaterThan(began + 200_000));
  await expect(capture(scriptedModel(soup('second-soup')))).rejects.toMatchObject({
    code: 'conflict',
  });
  finish();
  await first;
  vi.useRealTimers();
});
