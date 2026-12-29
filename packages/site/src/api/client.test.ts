import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { Store } from '../store.ts';
import { ApiClient } from './client.ts';

/** The recorded contract, which the Worker's own tests read too. */
const FIXTURES = new URL('../../../../tests/contracts/i2/', import.meta.url);

interface Contract {
  request: { method: string; path: string; access: string; body?: object };
  responses: Record<string, { status: number; body?: object }>;
}

const read = (name: string) =>
  JSON.parse(readFileSync(new URL(`${name}.json`, FIXTURES), 'utf8')) as Contract;

const TOKEN = 'example-token';

function invent(name: string, outcome = 'ok') {
  const contract = read(name);
  const recorded = contract.responses[outcome];
  if (!recorded) throw new Error(`${name} has no answer "${outcome}"`);
  const token = new Store<string | null>(TOKEN);
  const end = vi.fn(() => token.set(null));
  const fetch = vi.fn<(path: string, init: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(
      new Response(recorded.body ? JSON.stringify(recorded.body) : null, {
        status: recorded.status,
      }),
    ),
  );
  return { api: new ApiClient(fetch, { token, end }), token, end, fetch, contract, recorded };
}

const ID = 'an/id';
const STEP = 'dish/part/step.2';

/** One call for each contract the site uses, made with what the contract's request carries. */
const calls: Record<string, (api: ApiClient) => Promise<unknown>> = {
  'devices-sign-in': (api) => api.signIn('the household code', 'Kitchen iPad'),
  'devices-me': (api) => api.setPerson('shared', TOKEN),
  'cooks-active': (api) => api.activeCook(),
  'cooks-ticket': (api) => api.liveTicket(ID),
  'cooks-mark-step': (api) => api.markStep(ID, STEP, 'done'),
};

const made = Object.entries(calls).map(([name, call]) => ({ name, call }));

test.each(made)('$name is asked as the contract records it', async ({ name, call }) => {
  const { api, fetch, contract } = invent(name);
  await call(api);
  const [path, init] = fetch.mock.calls[0] ?? [];
  const { request } = contract;
  const expected = request.path
    .replace(':id', encodeURIComponent(ID))
    .replace(':stepId', encodeURIComponent(STEP));
  expect(path).toBe(`/api/v1${expected}`);
  expect(init?.method).toBe(request.method);
  expect(request.body ?? {}).toMatchObject(
    JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as object,
  );
  const authorised = new Headers(init?.headers).get('authorization');
  expect(authorised).toBe(request.access === 'device' ? `Bearer ${TOKEN}` : null);
});

const refusals = made.flatMap((one) =>
  Object.entries(read(one.name).responses)
    .filter(([, { status }]) => status >= 400)
    .map(([outcome]) => ({ ...one, outcome })),
);

test.each(refusals)('$name reports "$outcome" by its code', async ({ name, call, outcome }) => {
  await expect(call(invent(name, outcome).api)).rejects.toMatchObject({ code: outcome });
});

test('no cook is an answer, not an error', async () => {
  expect(await invent('cooks-active', 'nothing').api.activeCook()).toBeNull();
});

test('a refused token signs the device out', async () => {
  const { api, end } = invent('cooks-active', 'unauthorised');
  await expect(api.activeCook()).rejects.toThrow();
  expect(end).toHaveBeenCalledOnce();
});

test('a refusal of the old token does not sign out someone who has just signed in', async () => {
  const { api, token, end } = invent('cooks-active', 'unauthorised');
  const asked = api.activeCook();
  token.set('a-newer-token');
  await expect(asked).rejects.toThrow();
  expect(end).not.toHaveBeenCalled();
});

test('no answer at all is told apart from a refusal', async () => {
  const { token, end } = invent('cooks-active');
  const api = new ApiClient(() => Promise.reject(new TypeError('no network')), { token, end });
  await expect(api.activeCook()).rejects.toMatchObject({ code: 'offline' });
});

test('what is stored now is asked for with a short limit, and not at all without a sign-in', async () => {
  const { api, token, fetch } = invent('library-read');
  const limit = vi.spyOn(AbortSignal, 'timeout');
  expect(await api.storedNow()).toHaveProperty('recipes');
  expect(limit).toHaveBeenLastCalledWith(3000);
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/v1/library', expect.anything());
  token.set(null);
  expect(await api.storedNow()).toBeNull();
  expect(fetch).toHaveBeenCalledOnce();
  limit.mockRestore();
});
