import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import config from '../config/invites.json';
import limits from '../config/limits.json';
import passkeys from '../config/passkeys.json';
import { call, fakeOutside, freshStore, signIn } from '../test/app.ts';
import { TEST_BINDINGS } from '../test/bindings.ts';
import { startClock } from '../test/clock.ts';
import { expectKept } from '../test/contracts.ts';
import { addPasskey, signInAs, signInQuestion } from '../test/passkeys.ts';

const MINUTE = 60_000;
const later = (minutes: number) => vi.setSystemTime(Date.now() + minutes * MINUTE);

let token: string;
let device: string;
beforeEach(async () => {
  fakeOutside();
  startClock();
  await freshStore();
  ({ token, id: device } = await signInAs('sam'));
});
afterEach(() => vi.useRealTimers());

const invite = (body: object = {}, by = token) =>
  call('POST', '/invites', { token: by, body: { person: 'laura', kind: 'link', ...body } });
const secretOf = async (response: Response) => {
  expect(response.status).toBe(201);
  return (await response.json<{ secret: string }>()).secret;
};
const accept = (secret: string, address = '192.0.2.1') =>
  call('POST', '/invites/accept', {
    body: { secret, name: 'New phone' },
    headers: { 'CF-Connecting-IP': address },
  });

test('an invite lets one device in, once, as the person it is for', async () => {
  const secret = await secretOf(await invite());
  const answers = await Promise.all([accept(secret), accept(secret)]);
  expect(answers.map(({ status }) => status).sort()).toEqual([201, 401]);
  const joined = await answers
    .find(({ status }) => status === 201)
    ?.json<{ token: string; person: string }>();
  expect(joined?.person).toBe('laura');
  const me = await call('GET', '/devices/me', { token: joined?.token ?? '' });
  expect(await me.json()).toMatchObject({ name: 'New phone', person: 'laura' });
});

test('whoever is let in can add their passkey at once, without the code', async () => {
  const joined = await accept(await secretOf(await invite()));
  const { token: hers } = await joined.json<{ token: string }>();
  expect((await addPasskey(hers)).response.status).toBe(201);
});

test('a number can be typed with spaces, and lets in a shared device', async () => {
  const secret = await secretOf(await invite({ kind: 'number', person: 'shared' }));
  expect(secret).toMatch(new RegExp(`^\\d{${config.number.digits}}$`));
  const joined = await accept(` ${secret.slice(0, 4)} ${secret.slice(4)} `);
  expect(await joined.json()).toMatchObject({ person: 'shared' });
});

test.each(['link', 'number'] as const)('a %s stops working when its time is up', async (kind) => {
  const { minutes } = config[kind];
  const early = await secretOf(await invite({ kind }));
  later(minutes - 1);
  expect((await accept(early)).status).toBe(201);
  const code = TEST_BINDINGS.HOUSEHOLD_CODE;
  const late = await secretOf(await invite({ kind, code }));
  later(minutes);
  expect((await accept(late)).status).toBe(401);
});

test('a second invite for the same person takes the place of the first', async () => {
  const first = await secretOf(await invite());
  const other = await secretOf(await invite({ person: 'sam' }));
  const second = await secretOf(await invite());
  expect((await accept(first)).status).toBe(401);
  expect((await accept(second)).status).toBe(201);
  expect((await accept(other)).status).toBe(201);
});

test('signing out the device that made an invite takes it back', async () => {
  const secret = await secretOf(await invite());
  const other = await signInAs('laura');
  expect((await call('DELETE', `/devices/${device}`, { token: other.token })).status).toBe(204);
  expect((await accept(secret)).status).toBe(401);
});

test('a shared device can invite nobody, and nobody unknown is invited', async () => {
  const shared = await signIn('Kitchen iPad');
  expect((await invite({}, shared.token)).status).toBe(409);
  expect((await invite({ person: 'someone else' })).status).toBe(422);
});

test('an invite for somebody who no longer uses the app lets nobody in', async () => {
  const secret = await secretOf(await invite());
  await env.DB.prepare("UPDATE invites SET person = 'someone else'").run();
  expect((await accept(secret)).status).toBe(401);
});

test('some time after signing in, inviting takes a passkey or the code', async () => {
  const { phone } = await addPasskey(token);
  later(passkeys.freshSignInMinutes);
  expect((await invite()).status).toBe(409);
  expect((await invite({ code: 'wrong' })).status).toBe(422);
  expect((await invite({ code: TEST_BINDINGS.HOUSEHOLD_CODE })).status).toBe(201);
  const proof = await phone.get(await signInQuestion());
  expect((await invite({ proof })).status).toBe(201);
  expect((await invite({ proof })).status).toBe(422);
});

test('wrong invites and wrong codes count towards one limit', async () => {
  const secret = await secretOf(await invite());
  for (let n = 0; n < limits.codeAttempts.perAddress.max; n += 1) await accept('12345678');
  expect((await accept(secret)).status).toBe(429);
  const code = TEST_BINDINGS.HOUSEHOLD_CODE;
  const headers = { 'CF-Connecting-IP': '192.0.2.1' };
  const signingIn = await call('POST', '/devices', { body: { code, name: 'Phone' }, headers });
  expect(signingIn.status).toBe(429);
  expect((await accept(secret, '192.0.2.2')).status).toBe(201);
});

test('inviting and joining answer as agreed', async () => {
  const made = await invite();
  await expectKept(made.clone(), 'invites-create', 'ok');
  const secret = await secretOf(made);
  await expectKept(await invite({ person: 'someone else' }), 'invites-create', 'invalid');
  await expectKept(await accept(secret), 'invites-accept', 'ok');
  await expectKept(await accept(secret), 'invites-accept', 'unauthorised');
  await expectKept(await accept(' '), 'invites-accept', 'invalid');
  for (let n = 0; n < limits.codeAttempts.perAddress.max; n += 1) await accept(secret);
  await expectKept(await accept(secret), 'invites-accept', 'rate-limited');
  later(passkeys.freshSignInMinutes);
  await expectKept(await invite(), 'invites-create', 'conflict');
});
