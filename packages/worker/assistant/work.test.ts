/** Work done in the background: it carries on with nobody waiting, and what comes of it is kept. */
import { env } from 'cloudflare:workers';
import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import type { Work } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import config from '../config/assistant.json';
import { addDraft } from '../store/drafts.ts';
import { call, freshStore, signIn } from '../test/app.ts';
import { expectKept } from '../test/contracts.ts';
import { cookies } from '../test/drafts.ts';
import { fakeGitHub } from '../test/github.ts';

let token: string;
const { startAfterSeconds } = config.work;
beforeEach(async () => {
  // Held back, so that each test says when the work is done and the alarm never races it.
  config.work.startAfterSeconds = 3600;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  await fakeGitHub();
  await freshStore();
  ({ token } = await signIn());
});

afterEach(() => {
  config.work.startAfterSeconds = startAfterSeconds;
});

const LATER = { Prefer: 'respond-async' };
const soup = { job: 'capture', text: 'Leek soup.' };

async function start(body: object): Promise<string> {
  const response = await call('POST', '/assistant', { token, body, headers: LATER });
  await expectKept(response.clone(), 'assistant-later', 'ok');
  const { work } = await response.json<{ work: { id: string } }>();
  return work.id;
}
const read = async (id: string): Promise<Work> =>
  (await call('GET', `/assistant/work/${id}`, { token })).json();
const unfinished = async (): Promise<Work[]> =>
  (await (await call('GET', '/assistant/work', { token })).json<{ work: Work[] }>()).work;
/** Does the work now, as the alarm would a moment later. */
const doNow = (id: string) => {
  const objects = env.WORK;
  if (!objects) throw new Error('No WORK binding');
  return runDurableObjectAlarm(objects.get(objects.idFromName(id)));
};
const draftCount = async () =>
  (await (await call('GET', '/drafts', { token })).json<{ drafts: unknown[] }>()).drafts.length;

test('a recipe asked for in the background is answered at once, and made with nobody waiting', async () => {
  const id = await start(soup);
  expect(await read(id)).toMatchObject({
    id,
    job: 'capture',
    asked: 'Leek soup.',
    state: 'working',
  });
  expect(await unfinished()).toMatchObject([{ id, state: 'working' }]);
  await expectKept(
    await call('GET', `/assistant/work/${id}`, { token }),
    'assistant-work-read',
    'working',
  );
  await expectKept(await call('GET', '/assistant/work', { token }), 'assistant-work-list', 'some');
  expect(await draftCount()).toBe(0);

  await doNow(id);
  const done = await read(id);
  expect(done).toMatchObject({ state: 'done', reply: { draft: {}, example: true, usage: {} } });
  await expectKept(
    await call('GET', `/assistant/work/${id}`, { token }),
    'assistant-work-read',
    'ok',
  );
  expect(await draftCount()).toBe(1);
  // What was done waits as a draft, so it is not listed as unfinished too.
  expect(await unfinished()).toEqual([]);
});

test('without being told the caller will come back, the answer is the recipe itself', async () => {
  const response = await call('POST', '/assistant', { token, body: soup });
  expect(response.status).toBe(200);
  expect(await response.json()).toHaveProperty('draft');
});

test('a quick job is answered there and then, whatever the caller says', async () => {
  const body = { job: 'preference', text: 'Less salt for everybody.' };
  const response = await call('POST', '/assistant', { token, body, headers: LATER });
  expect(response.status).toBe(200);
});

test('work that fails says why, as the request would have, and can be dismissed', async () => {
  const id = await start({
    job: 'change-recipe',
    text: 'Less salt.',
    context: { recipe: 'no-such' },
  });
  await doNow(id);
  const failed = await read(id);
  expect(failed).toMatchObject({ state: 'failed', problem: { code: 'not-found' } });
  expect(await unfinished()).toMatchObject([{ id, state: 'failed' }]);
  const at = `/assistant/work/${id}`;
  await expectKept(await call('GET', at, { token }), 'assistant-work-read', 'failed');
  await expectKept(await call('DELETE', at, { token }), 'assistant-work-dismiss', 'ok');
  expect(await unfinished()).toEqual([]);
  await expectKept(await call('GET', at, { token }), 'assistant-work-read', 'not-found');
  await expectKept(await call('DELETE', at, { token }), 'assistant-work-dismiss', 'not-found');
});

test('photos are kept with the work and reach the job', async () => {
  const { jpeg } = await import('../test/jpeg.ts');
  const images = [1, 2].map(() => ({ type: 'image/jpeg', data: jpeg([]).toBase64() }));
  const id = await start({ job: 'capture', images });
  expect(await read(id)).toMatchObject({ asked: '2 photos' });
  await doNow(id);
  const done = await read(id);
  expect(done.state).toBe('done');
  const draft = done.state === 'done' ? done.reply.draft?.id : '';
  const kept = await (
    await call('GET', `/drafts/${draft}`, { token })
  ).json<{
    source: { images: unknown[] };
  }>();
  expect(kept.source.images).toHaveLength(2);
});

test('work that never finished is said to have been interrupted, not left as being done', async () => {
  const id = await start(soup);
  await env.DB.prepare('UPDATE work SET started_at = ?')
    .bind(Date.now() - 3_600_000)
    .run();
  expect(await read(id)).toMatchObject({ state: 'failed', problem: { code: 'unavailable' } });
});

test('only a signed-in device can ask about work', async () => {
  const id = await start(soup);
  const at = `/assistant/work/${id}`;
  await expectKept(await call('GET', at), 'assistant-work-read', 'unauthorised');
  await expectKept(await call('GET', '/assistant/work'), 'assistant-work-list', 'unauthorised');
  await expectKept(await call('DELETE', at), 'assistant-work-dismiss', 'unauthorised');
});

test('a try that was cut short is made again, once the reading it left behind is given up', async () => {
  const id = await start(soup);
  const objects = env.WORK;
  if (!objects) throw new Error('No WORK binding');
  const object = objects.get(objects.idFromName(id));
  // The first try claimed the reading and was stopped before it could let go.
  const { readingKey, claimReading } = await import('../store/readings.ts');
  const key = await readingKey([soup.text, undefined, undefined, []]);
  await claimReading(env, key, 60_000);
  await runInDurableObject(object, (_, state) => state.storage.kv.put('tries', 1));

  await doNow(id);
  expect(await read(id)).toMatchObject({ state: 'working' });
  expect(await draftCount()).toBe(0);
  const next = await runInDurableObject(object, (_, state) => state.storage.getAlarm());
  expect(next).toBeGreaterThan(Date.now() + 60_000);

  await env.DB.prepare('UPDATE readings SET started_at = 0').run();
  await doNow(id);
  expect(await read(id)).toMatchObject({ state: 'done' });
  expect(await draftCount()).toBe(1);
});

test('a try that finds its draft has moved on says so at once, and does not wait', async () => {
  const draft = await addDraft(env, {
    ...{ recipe: cookies, parts: [], flags: [] },
    ...{ source: { text: 'Cookies.', images: [] }, isExample: false },
  });
  const context = { draft, revision: 1, recipe: cookies, parts: [] };
  const id = await start({ job: 'change-draft', text: 'No flour.', context });
  const objects = env.WORK;
  if (!objects) throw new Error('No WORK binding');
  const object = objects.get(objects.idFromName(id));
  await runInDurableObject(object, (_, state) => state.storage.kv.put('tries', 1));
  await doNow(id);
  expect(await read(id)).toMatchObject({ state: 'failed', problem: { code: 'conflict' } });
});

test('work cut short more often than it may be tried is given up, and nothing asks the model again', async () => {
  const id = await start(soup);
  const objects = env.WORK;
  if (!objects) throw new Error('No WORK binding');
  const object = objects.get(objects.idFromName(id));
  await runInDurableObject(object, (_, state) => state.storage.kv.put('tries', 2));
  await doNow(id);
  expect(await read(id)).toMatchObject({ state: 'failed', problem: { code: 'unavailable' } });
  expect(await draftCount()).toBe(0);
  expect(await doNow(id)).toBe(false);
});

test('when what was made cannot be written down, it is written later and not made twice', async () => {
  const id = await start({ job: 'invent', text: 'A leek soup for two.' });
  await env.DB.exec('ALTER TABLE work RENAME TO work_away');
  await doNow(id);
  expect(await draftCount()).toBe(1);
  await env.DB.exec('ALTER TABLE work_away RENAME TO work');
  expect(await read(id)).toMatchObject({ state: 'working' });

  await doNow(id);
  expect(await read(id)).toMatchObject({ state: 'done', reply: { draft: {} } });
  expect(await draftCount()).toBe(1);
  expect(await doNow(id)).toBe(false);
});
