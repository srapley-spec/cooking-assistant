import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import agreed from '../../../../tests/contracts/i8/push.json';
import type { Env } from '../../env.ts';
import { pushTargets, registerForPush } from '../../store/push-registrations.ts';
import { addDevice } from '../../store/devices.ts';
import { call, fakeOutside, freshStore, house, startCook } from '../../test/app.ts';
import { passSeconds, startClock } from '../../test/clock.ts';
import { expectShape } from '../../test/contracts.ts';
import { pushToAll } from './index.ts';
import { alertPush, refreshPush } from './payload.ts';

const ALERT = { alertId: 'a-1', title: 'Title', body: 'Do it.', speak: 'Do it.' };
const tokenOf = (letter: string) => letter.repeat(64);

/** A key made up for this run, in the form Apple gives them out. */
async function withAppleKey(): Promise<{ env: Env; publicKey: CryptoKey }> {
  const keys = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const bytes = (await crypto.subtle.exportKey('pkcs8', keys.privateKey)) as ArrayBuffer;
  const body = btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const label = 'PRIVATE KEY';
  const pem = `-----BEGIN ${label}-----\n${body}\n-----END ${label}-----`;
  // A key id of its own, because the signed token is kept for each key id.
  return {
    env: { ...env, APNS_KEY: pem, APNS_KEY_ID: crypto.randomUUID() },
    publicKey: keys.publicKey,
  };
}

async function register(letter: string, environment: 'sandbox' | 'production' = 'production') {
  const { id } = await addDevice(env, letter, 'shared');
  await registerForPush(env, id, { deviceToken: tokenOf(letter), environment });
}

const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

beforeEach(freshStore);
afterEach(() => vi.useRealTimers());

test('both messages are as agreed with the app', () => {
  const alert = alertPush('example-1', ALERT);
  expectShape(alert, agreed.messages.alert);
  expect(alert.headers['apns-collapse-id']).toBe(ALERT.alertId);
  expect(refreshPush('example-1')).toEqual(agreed.messages.refresh);
});

test('each device gets it from the right Apple server, with a token Apple can check', async () => {
  const outside = fakeOutside();
  await register('a');
  await register('b', 'sandbox');
  const apple = await withAppleKey();
  await pushToAll(apple.env, alertPush('example-1', ALERT));
  expect(outside.sent.map(({ url }) => url).sort()).toEqual([
    `https://api.push.apple.com/3/device/${tokenOf('a')}`,
    `https://api.sandbox.push.apple.com/3/device/${tokenOf('b')}`,
  ]);
  const token = outside.sent[0]?.headers.get('authorization')?.replace('bearer ', '') ?? '';
  const [head = '', claims = '', signature = ''] = token.split('.');
  const valid = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    apple.publicKey,
    fromBase64Url(signature),
    new TextEncoder().encode(`${head}.${claims}`),
  );
  expect(valid).toBe(true);
});

test('a device Apple no longer knows is forgotten, and does not stop the others', async () => {
  const outside = fakeOutside((url) =>
    url.endsWith(tokenOf('a'))
      ? Response.json({ reason: 'Unregistered' }, { status: 410 })
      : new Response(),
  );
  await register('a');
  await register('b');
  await pushToAll((await withAppleKey()).env, alertPush('example-1', ALERT));
  expect(outside.sent).toHaveLength(2);
  expect(await pushTargets(env)).toMatchObject([{ deviceToken: tokenOf('b') }]);
});

test('Apple being down forgets nobody and throws nothing', async () => {
  fakeOutside(() => new Response(null, { status: 503 }));
  await register('a');
  await pushToAll((await withAppleKey()).env, refreshPush('example-1'));
  expect(await pushTargets(env)).toHaveLength(1);
});

test('until Sam has entered the key, nothing is sent', async () => {
  const outside = fakeOutside();
  await register('a');
  await pushToAll(env, refreshPush('example-1'));
  expect(outside.sent).toHaveLength(0);
});

test('a phone that signs in again is registered once', async () => {
  await register('a');
  await register('a');
  expect(await pushTargets(env)).toHaveLength(1);
});

test('during a cook, a probe reaching target and an unconfirmed step are pushed once', async () => {
  const outside = fakeOutside();
  startClock();
  Object.assign(env, { APNS_KEY: (await withAppleKey()).env.APNS_KEY });
  const client = await startCook();
  await call('POST', '/push/register', {
    token: client.token,
    body: { deviceToken: tokenOf('c'), environment: 'production' },
  });
  const shown = async () => {
    const alerts = outside
      .pushes()
      .filter(({ headers }) => headers.get('apns-push-type') === 'alert');
    return Promise.all(alerts.map(async ({ body }) => JSON.parse(await body) as typeof ALERT));
  };
  await passSeconds(client.cook, 120);
  expect(await shown()).toEqual([]);
  await passSeconds(client.cook, 120);
  await vi.waitFor(async () => expect(await shown()).toHaveLength(1));
  expect((await shown())[0]).toMatchObject({ title: 'Not confirmed yet' });

  const reading = { source: 'probe-1', kind: 'core-temperature', value: 60 };
  const readings = [{ ...reading, at: new Date().toISOString() }];
  await house('POST', '/ingest/readings', { readings });
  await house('POST', '/ingest/readings', { readings: [] });
  await vi.waitFor(async () => expect(await shown()).toHaveLength(2));
  expect((await shown())[1]?.body).toBe('Take the example roast out of the main oven.');
});
