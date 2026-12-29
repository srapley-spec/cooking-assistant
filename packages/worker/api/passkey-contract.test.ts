import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import config from '../config/passkeys.json';
import { call, fakeOutside, freshStore } from '../test/app.ts';
import { PretendPhone } from '../test/authenticator.ts';
import { startClock } from '../test/clock.ts';
import { expectKept } from '../test/contracts.ts';
import {
  addOptions,
  addPasskey,
  askToAdd,
  sendNew,
  signInAs,
  signInQuestion,
  signInWith,
} from '../test/passkeys.ts';

const ASK = '/passkeys/sign-in/options';

let token: string;
beforeEach(async () => {
  fakeOutside();
  startClock();
  await freshStore();
  ({ token } = await signInAs('sam'));
});
afterEach(() => vi.useRealTimers());

test('signing in with a passkey answers as agreed', async () => {
  const { phone } = await addPasskey(token);
  await expectKept(await call('POST', ASK), 'passkeys-sign-in-options', 'ok');
  await expectKept(await signInWith(phone), 'passkeys-sign-in', 'ok');
  await expectKept(
    await signInWith(phone, { verified: false }),
    'passkeys-sign-in',
    'unauthorised',
  );
  for (let n = 0; n < config.openChallenges.perAddress; n += 1) await call('POST', ASK);
  await expectKept(await call('POST', ASK), 'passkeys-sign-in-options', 'rate-limited');
});

test('adding a passkey answers as agreed', async () => {
  await expectKept(await askToAdd(token), 'passkeys-options', 'ok');
  const phone = await PretendPhone.make();
  const add = async () => sendNew(token, await phone.create(await addOptions(token)));
  await expectKept(await add(), 'passkeys-add', 'ok');
  await expectKept(await add(), 'passkeys-add', 'conflict');
  vi.setSystemTime(Date.now() + config.freshSignInMinutes * 60_000);
  await expectKept(await askToAdd(token), 'passkeys-options', 'conflict');
  await expectKept(await askToAdd(token, { code: 'wrong' }), 'passkeys-options', 'wrong-code');
});

test('listing and removing passkeys answers as agreed', async () => {
  const { response } = await addPasskey(token);
  const { id } = await response.json<{ id: string }>();
  await expectKept(await call('GET', '/passkeys', { token }), 'passkeys-list', 'ok');
  const remove = () => call('DELETE', `/passkeys/${id}`, { token });
  await expectKept(await remove(), 'passkeys-remove', 'ok');
  await expectKept(await remove(), 'passkeys-remove', 'not-found');
});

test('a bad answer from a passkey is refused as agreed', async () => {
  expect((await signInQuestion()).challenge).not.toBe('');
  const nonsense = { nonsense: true };
  const signIn = await call('POST', '/passkeys/sign-in', { body: nonsense });
  await expectKept(signIn, 'passkeys-sign-in', 'invalid');
  await expectKept(await sendNew(token, nonsense), 'passkeys-add', 'invalid');
});
