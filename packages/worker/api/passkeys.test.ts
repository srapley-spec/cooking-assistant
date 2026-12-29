import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import config from '../config/passkeys.json';
import { call, fakeOutside, freshStore, signIn } from '../test/app.ts';
import { PretendPhone, type Oddity } from '../test/authenticator.ts';
import { TEST_BINDINGS } from '../test/bindings.ts';
import { startClock } from '../test/clock.ts';
import {
  addOptions,
  addPasskey,
  askToAdd,
  sendNew,
  sendProof,
  signInAs,
  signInQuestion,
  signInWith,
} from '../test/passkeys.ts';

const MINUTE = 60_000;
const later = (minutes: number) => vi.setSystemTime(Date.now() + minutes * MINUTE);

let token: string;
beforeEach(async () => {
  fakeOutside();
  startClock();
  await freshStore();
  ({ token } = await signInAs('sam'));
});
afterEach(() => vi.useRealTimers());

const list = async () =>
  (await call('GET', '/passkeys', { token })).json<{
    passkeys: { id: string; person: string }[];
    needsProof: boolean;
  }>();

test('a passkey signs a new device in as the person it belongs to', async () => {
  const { phone, response } = await addPasskey(token);
  expect(response.status).toBe(201);
  const signedIn = await signInWith(phone);
  expect(signedIn.status).toBe(201);
  const device = await signedIn.json<{ id: string; token: string; person: string }>();
  expect(device.person).toBe('sam');
  const me = await call('GET', '/devices/me', { token: device.token });
  expect(await me.json()).toMatchObject({ id: device.id, name: 'New iPad', person: 'sam' });
});

test('the question asks for a face, a finger or a passcode, and names nobody', async () => {
  await addPasskey(token);
  const options = await signInQuestion();
  expect(options).toMatchObject({ rpId: 'example.test', userVerification: 'required' });
  expect(options.allowCredentials ?? []).toEqual([]);
  expect(await addOptions(token)).toMatchObject({
    rp: { id: 'example.test' },
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    excludeCredentials: [{ type: 'public-key' }],
  });
});

const WRONG: [string, Oddity][] = [
  ['from another site', { origin: 'https://elsewhere.example.test' }],
  ['for another site', { siteId: 'elsewhere.example.test' }],
  ['without a face, a finger or a passcode', { verified: false }],
  ['to a question nobody asked', { challenge: 'bWFkZSB1cA' }],
];

test.each(WRONG)('an answer %s signs nobody in', async (_, odd) => {
  const { phone } = await addPasskey(token);
  expect((await signInWith(phone, odd)).status).toBe(401);
  expect((await signInWith(phone)).status).toBe(201);
});

test.each(WRONG)('an answer %s adds no passkey', async (_, odd) => {
  const { response } = await addPasskey(token, odd);
  expect(response.status).toBe(422);
  expect((await list()).passkeys).toEqual([]);
});

test('a passkey nobody added, or signed by another key, opens nothing', async () => {
  const { phone } = await addPasskey(token);
  const stranger = await PretendPhone.make();
  expect((await signInWith(stranger)).status).toBe(401);
  const forged = { ...(await stranger.get(await signInQuestion())), id: phone.id, rawId: phone.id };
  expect((await sendProof(forged)).status).toBe(401);
});

test('an answer works once', async () => {
  const { phone } = await addPasskey(token);
  const answer = await phone.get(await signInQuestion());
  const both = await Promise.all([sendProof(answer), sendProof(answer)]);
  expect(both.map(({ status }) => status).sort()).toEqual([201, 401]);
});

test('an answer that comes too late is refused', async () => {
  const { phone } = await addPasskey(token);
  const answer = await phone.get(await signInQuestion());
  later(config.challengeMinutes);
  expect((await sendProof(answer)).status).toBe(401);
});

test('a question for one purpose or device cannot be answered for another', async () => {
  const { phone } = await addPasskey(token);
  const adding = await addOptions(token);
  const asSignIn = await phone.get({ challenge: adding.challenge, rpId: 'example.test' });
  expect((await sendProof(asSignIn)).status).toBe(401);
  const other = await signInAs('laura');
  const answer = await (await PretendPhone.make()).create(await addOptions(token));
  expect((await sendNew(other.token, answer)).status).toBe(422);
  const asked = await signInQuestion();
  const fromSignIn = await (
    await PretendPhone.make()
  ).create({ ...adding, challenge: asked.challenge });
  expect((await sendNew(token, fromSignIn)).status).toBe(422);
});

test('a passkey whose count goes backwards has been copied, and is refused', async () => {
  const { phone } = await addPasskey(token);
  expect((await signInWith(phone, { counter: 5 })).status).toBe(201);
  expect((await signInWith(phone, { counter: 5 })).status).toBe(401);
  expect((await signInWith(phone, { counter: 6 })).status).toBe(201);
});

test('a removed passkey opens nothing, and what it signed in stays signed in', async () => {
  const { phone, response } = await addPasskey(token);
  const { id } = await response.json<{ id: string }>();
  const device = await (await signInWith(phone)).json<{ token: string }>();
  expect((await call('DELETE', `/passkeys/${id}`, { token })).status).toBe(204);
  expect((await signInWith(phone)).status).toBe(401);
  expect((await call('GET', '/devices/me', { token: device.token })).status).toBe(200);
});

test('the same passkey cannot be added twice', async () => {
  const phone = await PretendPhone.make();
  const add = async () => sendNew(token, await phone.create(await addOptions(token)));
  expect((await add()).status).toBe(201);
  expect((await add()).status).toBe(409);
  expect((await list()).passkeys).toHaveLength(1);
});

test('a device that changes hands cannot finish adding a passkey for either person', async () => {
  const answer = await (await PretendPhone.make()).create(await addOptions(token));
  const becomes = (person: string) =>
    call('PUT', '/devices/me', { token, body: { person } }).then(({ status }) => status);
  expect(await becomes('laura')).toBe(204);
  expect((await sendNew(token, answer)).status).toBe(422);
  const another = await (await PretendPhone.make()).create(await addOptions(token));
  expect(await becomes('shared')).toBe(204);
  expect((await sendNew(token, another)).status).toBe(422);
  expect((await list()).passkeys).toEqual([]);
});

test('the passkey of somebody who no longer uses the app opens nothing', async () => {
  const { phone } = await addPasskey(token);
  await env.DB.prepare("UPDATE passkeys SET person = 'someone else'").run();
  expect((await signInWith(phone)).status).toBe(401);
});

test('a shared device has no passkey of its own', async () => {
  const shared = await signIn('Kitchen iPad');
  expect((await askToAdd(shared.token)).status).toBe(409);
});

test('a device signed in a while ago needs the household code to add one', async () => {
  expect((await list()).needsProof).toBe(false);
  later(config.freshSignInMinutes);
  expect((await list()).needsProof).toBe(true);
  expect((await askToAdd(token)).status).toBe(409);
  // Not 401, which would sign the device out.
  expect((await askToAdd(token, { code: 'wrong' })).status).toBe(422);
  expect((await askToAdd(token, { code: TEST_BINDINGS.HOUSEHOLD_CODE })).status).toBe(200);
});

test('instead of the code, the passkey of the person whose device it is will do', async () => {
  const { phone } = await addPasskey(token);
  const { phone: hers } = await addPasskey((await signInAs('laura')).token);
  later(config.freshSignInMinutes);
  const prove = async (from: PretendPhone, odd?: Oddity) =>
    askToAdd(token, { proof: await from.get(await signInQuestion(), odd) });
  expect((await prove(phone)).status).toBe(200);
  expect((await prove(phone, { verified: false })).status).toBe(422);
  expect((await prove(hers)).status).toBe(422);
});

test('wrong codes here count towards the one limit', async () => {
  later(config.freshSignInMinutes);
  for (let n = 0; n < 5; n += 1) await askToAdd(token, { code: 'wrong' });
  const code = TEST_BINDINGS.HOUSEHOLD_CODE;
  expect((await askToAdd(token, { code })).status).toBe(429);
  expect((await call('POST', '/devices', { body: { code, name: 'Phone' } })).status).toBe(429);
});

test('a stranger cannot fill the store with questions', async () => {
  const ask = (address: string) =>
    call('POST', '/passkeys/sign-in/options', { headers: { 'CF-Connecting-IP': address } });
  for (let n = 0; n < config.openChallenges.perAddress; n += 1) {
    expect((await ask('192.0.2.1')).status).toBe(200);
  }
  expect((await ask('192.0.2.1')).status).toBe(429);
  expect((await ask('192.0.2.2')).status).toBe(200);
  later(config.challengeMinutes);
  expect((await ask('192.0.2.1')).status).toBe(200);
});

test('questions from everywhere are limited together', async () => {
  const rows = env.DB.prepare(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
     INSERT INTO passkey_challenges (challenge, address, expires_at)
     SELECT 'c' || i, 'a' || i, ? FROM n`,
  );
  await rows.bind(config.openChallenges.overall, Date.now() + MINUTE).run();
  expect((await call('POST', '/passkeys/sign-in/options')).status).toBe(429);
});

test('a device that is signed out cannot finish adding a passkey', async () => {
  const other = await signInAs('laura');
  const answer = await (await PretendPhone.make()).create(await addOptions(other.token));
  expect((await call('DELETE', `/devices/${other.id}`, { token })).status).toBe(204);
  expect((await sendNew(other.token, answer)).status).toBe(401);
  expect(await env.DB.prepare('SELECT * FROM passkey_challenges').first()).toBeNull();
});

test('without the address of the app there are no passkeys, and the code still works', async () => {
  Object.assign(env, { PUBLIC_ORIGIN: undefined });
  try {
    expect((await call('POST', '/passkeys/sign-in/options')).status).toBe(503);
    expect((await askToAdd(token)).status).toBe(503);
    await signIn();
  } finally {
    Object.assign(env, { PUBLIC_ORIGIN: TEST_BINDINGS.PUBLIC_ORIGIN });
  }
});
