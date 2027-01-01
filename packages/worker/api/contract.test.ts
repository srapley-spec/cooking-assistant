import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { TEST_BINDINGS } from '../test/bindings.ts';
import { call, fakeOutside, freshStore, house, startCook, type Client } from '../test/app.ts';
import { passSeconds, startClock } from '../test/clock.ts';
import { CONTRACTS, contract, expectKept } from '../test/contracts.ts';
import { fakeGitHub } from '../test/github.ts';
import { ROUTES } from './routes.ts';

let client: Client;
beforeEach(async () => {
  fakeOutside();
  startClock();
  await freshStore();
  client = await startCook();
});
afterEach(() => vi.useRealTimers());

const own = CONTRACTS.filter(({ request }) => request.path.startsWith('/'));

test('every endpoint has an agreed example, and says who may call it', () => {
  const described = own.map(({ request }) => `${request.method} ${request.path} ${request.access}`);
  const served = ROUTES.map(({ method, path, access }) => `${method} ${path} ${access}`);
  // One endpoint can have several examples, as asking the assistant does.
  expect([...new Set(described)].sort()).toEqual(served.sort());
});

/** Fills in the parts of an address that vary. */
function address(path: string, parts: Record<string, string>): string {
  const all: Record<string, string> = { ':id': client.cook, ...parts };
  return path.replaceAll(/:\w+/g, (part) => encodeURIComponent(all[part] ?? 'made-up'));
}

/** Sends the example request exactly as agreed. */
function send(name: string, parts: Record<string, string> = {}, body?: unknown) {
  const { request } = contract(name);
  const token = request.access === 'house' ? TEST_BINDINGS.HA_INGEST_SECRET : client.token;
  return call(request.method, address(request.path, parts), {
    token,
    body: body ?? request.body,
  });
}

const step = { ':stepId': 'example-vegetables/chop' };

test.each([
  ['cooks-active', {}],
  ['cooks-active-alerts', {}],
  ['cooks-state', {}],
  ['cooks-meal', {}],
  ['cooks-meal-dated', {}],
  ['cooks-curves', {}],
  ['cooks-ticket', {}],
  ['cooks-mark-step', step],
  ['cooks-mark-step-in-place', step],
  ['cooks-shift', {}],
  ['cooks-add-timer', {}],
  ['cooks-change-timer', { ':timerId': 'example-roast/heat' }],
  ['cooks-readings', {}],
  ['cooks-put-probe', { ':number': '2' }],
  ['cooks-speaker', {}],
  ['cooks-spoken', {}],
  ['cooks-finish', {}],
  ['connectors-list', {}],
  ['devices-list', {}],
  ['devices-me', {}],
  ['devices-me-read', {}],
  ['push-register', {}],
  ['ingest-readings', {}],
  ['ingest-status', {}],
  ['speak-spoken', { ':alertId': 'a-0' }],
] as const)('%s answers as agreed', async (name, parts) => {
  await expectKept(await send(name, parts), name, 'ok');
});

test('devices-sign-in answers as agreed', async () => {
  const signIn = (code: string) => send('devices-sign-in', {}, { code, name: 'Phone' });
  await expectKept(await signIn(TEST_BINDINGS.HOUSEHOLD_CODE), 'devices-sign-in', 'ok');
  await expectKept(await signIn('wrong'), 'devices-sign-in', 'unauthorised');
  for (let n = 0; n < 5; n += 1) await signIn('wrong');
  await expectKept(await signIn('wrong'), 'devices-sign-in', 'rate-limited');
});

test('devices-me-face answers as agreed, and the face is then this device’s', async () => {
  await expectKept(await send('devices-me-face'), 'devices-me-face', 'conflict');
  await send('devices-me', {}, { person: 'laura' });
  await expectKept(await send('devices-me-face'), 'devices-me-face', 'ok');
  await expectKept(await send('devices-me-with-face'), 'devices-me-with-face', 'ok');
});

test('devices-remove answers as agreed', async () => {
  await expectKept(await send('devices-remove', { ':id': 'none' }), 'devices-remove', 'not-found');
  await expectKept(await send('devices-remove', { ':id': client.id }), 'devices-remove', 'ok');
});

test('connectors-remove answers as agreed', async () => {
  await expectKept(await send('connectors-remove'), 'connectors-remove', 'not-found');
});

test('cooks-start answers as agreed', async () => {
  await expectKept(await send('cooks-start'), 'cooks-start', 'conflict');
  await client.post('/finish');
  await expectKept(await send('cooks-start'), 'cooks-start', 'ok');
});

test('cooks-put-probe is refused as agreed once the step is finished', async () => {
  await client.post(`/steps/${encodeURIComponent('example-roast/roast')}`, { mark: 'done' });
  const answer = await send('cooks-put-probe', { ':number': '2' });
  await expectKept(answer, 'cooks-put-probe', 'conflict');
});

test('speak-next answers as agreed', async () => {
  await expectKept(await send('speak-next'), 'speak-next', 'nothing');
  await passSeconds(client.cook, 60);
  await house('POST', '/ingest/readings', { readings: [] });
  await passSeconds(client.cook, 70);
  await expectKept(await send('speak-next'), 'speak-next', 'ok');
});

test('an oven is set, and the house told and heard, as agreed', async () => {
  await expectKept(await send('ovens-next'), 'ovens-next', 'nothing');
  const ordered = await send('cooks-set-oven', { ':oven': 'small-oven' });
  await expectKept(ordered, 'cooks-set-oven', 'ok');
  await expectKept(await send('ovens-next'), 'ovens-next', 'ok');
  await expectKept(await send('ovens-result'), 'ovens-result', 'ok');
  await client.post('/finish');
  await expectKept(await send('ovens-next'), 'ovens-next', 'conflict');
});

test('with nothing cooking, the active cook answers as agreed', async () => {
  await client.post('/finish');
  await expectKept(await send('cooks-active'), 'cooks-active', 'nothing');
  await expectKept(await send('cooks-active-alerts'), 'cooks-active-alerts', 'nothing');
  await expectKept(await send('ingest-readings'), 'ingest-readings', 'conflict');
});

const examplesOf = (outcome: string) =>
  own.filter(({ responses }) => outcome in responses).map(({ name }) => name);

test.each(examplesOf('unauthorised').filter((name) => name !== 'devices-sign-in'))(
  '%s without a sign-in answers as agreed',
  async (name) => {
    const { request } = contract(name);
    const response = await call(request.method, address(request.path, {}), {
      body: request.body,
    });
    await expectKept(response, name, 'unauthorised');
  },
);

const takesBody = (name: string) => contract(name).request.body !== undefined;

test.each(examplesOf('invalid').filter(takesBody))(
  '%s with a bad body answers as agreed',
  async (name) => {
    await expectKept(await send(name, {}, { nonsense: true, readings: 'x' }), name, 'invalid');
  },
);

test.each(examplesOf('not-found').filter((name) => name.startsWith('cooks-')))(
  '%s on a cook or step that does not exist answers as agreed',
  async (name) => {
    // A cook the app never ran is looked for among the public records.
    await fakeGitHub();
    await expectKept(await send(name, { ':id': 'made-up' }), name, 'not-found');
  },
);
