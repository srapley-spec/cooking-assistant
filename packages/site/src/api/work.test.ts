import type { Work } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { askAssistant } from './assistant.ts';
import { ApiFailure } from './client.ts';
import { ASK_EVERY_MS, WILL_COME_BACK } from './work.ts';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const asked = {
  id: 'w1',
  job: 'invent',
  asked: 'A traybake',
  at: '2027-01-03T12:00:00.000Z',
} as const;
const working: Work = { ...asked, state: 'working' };
const done: Work = { ...asked, state: 'done', reply: { draft: { id: 'd1' } } };
const offline = () => Promise.reject(new ApiFailure('offline', 'No connection'));

/** A Worker that starts the work and then answers each look in turn, the last one for ever. */
function workerThat(...looks: (() => Promise<Work>)[]) {
  const ask = vi.fn((method: string) => {
    if (method === 'POST') return Promise.resolve({ v: 1, work: { id: 'w1' } });
    const look = looks.length > 1 ? looks.shift() : looks[0];
    return (look ?? offline)();
  });
  return { ask: ask as never, calls: ask.mock.calls as unknown[][] };
}
const request = { job: 'invent', text: 'A traybake', context: {} } as const;

test('a long job says it will come back, and waits until the work is done', async () => {
  const api = workerThat(
    () => Promise.resolve(working),
    offline,
    () => Promise.resolve(done),
  );
  const started = vi.fn();
  const reply = askAssistant(api, request, started);
  await vi.advanceTimersByTimeAsync(ASK_EVERY_MS * 3);
  expect(await reply).toEqual({ draft: { id: 'd1' } });
  expect(started).toHaveBeenCalledWith('w1');
  expect(api.calls[0]?.[4]).toEqual(WILL_COME_BACK);
  expect(api.calls.slice(1).map(([method, path]) => `${String(method)} ${String(path)}`)).toEqual(
    Array(3).fill('GET /assistant/work/w1'),
  );
});

test('a quick job does not say it will come back', async () => {
  const ask = vi.fn(() => Promise.resolve({ v: 1, answer: 'Yes.' }));
  await askAssistant(
    { ask: ask as never },
    { job: 'ask-step', text: 'Is it done?', context: {} as never },
  );
  expect((ask.mock.calls[0] as unknown[])[4]).toBeUndefined();
});

test('work that failed fails as the request would have', async () => {
  const problem = { code: 'cap-reached', message: 'The month is spent.' } as const;
  const api = workerThat(() => Promise.resolve({ ...asked, state: 'failed', problem }));
  const reply = askAssistant(api, request).catch((error: unknown) => error);
  await vi.advanceTimersByTimeAsync(ASK_EVERY_MS);
  expect(await reply).toMatchObject({ code: 'cap-reached', message: 'The month is spent.' });
});

test('looks that fail say nothing about the work, so the page goes on asking however long', async () => {
  const down = () => Promise.reject(new ApiFailure('unavailable', 'Restarting'));
  const api = workerThat(...Array<typeof offline>(200).fill(offline), down, () =>
    Promise.resolve(done),
  );
  const reply = askAssistant(api, request);
  await vi.advanceTimersByTimeAsync(ASK_EVERY_MS * 202);
  expect(await reply).toEqual({ draft: { id: 'd1' } });
});

test('work that has gone, or a device signed out, ends the wait', async () => {
  const gone = () => Promise.reject(new ApiFailure('not-found', 'No such work'));
  const reply = askAssistant(workerThat(gone), request).catch((error: unknown) => error);
  await vi.advanceTimersByTimeAsync(ASK_EVERY_MS);
  expect(await reply).toMatchObject({ code: 'not-found' });
  const out = () => Promise.reject(new ApiFailure('unauthorised', 'Signed out'));
  const refused = askAssistant(workerThat(out), request).catch((error: unknown) => error);
  await vi.advanceTimersByTimeAsync(ASK_EVERY_MS);
  expect(await refused).toMatchObject({ code: 'unauthorised' });
});
