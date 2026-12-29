import { env } from 'cloudflare:workers';
import { beforeEach, expect, test } from 'vitest';
import limits from '../config/limits.json';
import { TEST_BINDINGS } from '../test/bindings.ts';
import { call, fakeOutside, freshStore, signIn } from '../test/app.ts';

const { perAddress, overall } = limits.codeAttempts;
const from = (address: string) => ({ 'CF-Connecting-IP': address });
const tryCode = (code: string, address = '192.0.2.1') =>
  call('POST', '/devices', { body: { code, name: 'Phone' }, headers: from(address) });

beforeEach(async () => {
  fakeOutside();
  await freshStore();
});

test('a device signs in once, and only a hash of its token is kept', async () => {
  const { id, token } = await signIn('Kitchen iPad');
  const listed = await call('GET', '/devices', { token });
  expect(await listed.json()).toMatchObject({
    v: 1,
    thisDevice: id,
    devices: [{ id, name: 'Kitchen iPad', person: 'shared' }],
  });
  const stored = JSON.stringify(await env.DB.prepare('SELECT * FROM devices').all());
  expect(stored).not.toContain(token);
});

test('a wrong code is refused', async () => {
  const response = await tryCode('wrong');
  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ error: { code: 'unauthorised' } });
});

test('wrong codes from one address are limited, even with the right code after', async () => {
  for (let n = 0; n < perAddress.max; n += 1) expect((await tryCode('wrong')).status).toBe(401);
  expect((await tryCode('wrong')).status).toBe(429);
  expect((await tryCode(TEST_BINDINGS.HOUSEHOLD_CODE)).status).toBe(429);
  expect((await tryCode(TEST_BINDINGS.HOUSEHOLD_CODE, '192.0.2.9')).status).toBe(201);
});

test('guesses sent all at once are limited too', async () => {
  const answers = await Promise.all(Array.from({ length: 12 }, () => tryCode('wrong')));
  const judged = answers.filter(({ status }) => status === 401);
  expect(judged.length).toBeLessThanOrEqual(perAddress.max);
});

test('wrong codes from many addresses are limited together', async () => {
  for (let n = 0; n < overall.max; n += 1) await tryCode('wrong', `198.51.100.${n}`);
  expect((await tryCode('wrong', '203.0.113.1')).status).toBe(429);
});

test('right codes never use up the limit', async () => {
  for (let n = 0; n < perAddress.max + 2; n += 1) {
    expect((await tryCode(TEST_BINDINGS.HOUSEHOLD_CODE)).status).toBe(201);
  }
});

test('a device says who uses it, from the known names only', async () => {
  const { token } = await signIn();
  expect((await call('PUT', '/devices/me', { token, body: { person: 'nobody' } })).status).toBe(
    422,
  );
  expect((await call('PUT', '/devices/me', { token, body: { person: 'shared' } })).status).toBe(
    204,
  );
});

test('a revoked device can do nothing, and its push registration goes with it', async () => {
  const phone = await signIn('Phone');
  const tablet = await signIn('Tablet');
  const registered = await call('POST', '/push/register', {
    token: phone.token,
    body: { deviceToken: 'ab'.repeat(32), environment: 'sandbox' },
  });
  expect(registered.status).toBe(204);
  expect((await call('DELETE', `/devices/${phone.id}`, { token: tablet.token })).status).toBe(204);
  expect((await call('GET', '/devices', { token: phone.token })).status).toBe(401);
  expect(await env.DB.prepare('SELECT * FROM push_registrations').first()).toBeNull();
  expect((await call('DELETE', `/devices/${phone.id}`, { token: tablet.token })).status).toBe(404);
});

test('a body that is not JSON, or is far too long, is refused', async () => {
  const { token } = await signIn();
  const long = await call('PUT', '/devices/me', { token, body: 'x'.repeat(limits.maxBodyBytes) });
  expect(long.status).toBe(422);
});

test('a household code too short to be safe lets nobody in', async () => {
  const short = 'x'.repeat(limits.minimumCodeLength - 1);
  Object.assign(env, { HOUSEHOLD_CODE: short });
  try {
    expect((await tryCode(short)).status).toBe(503);
  } finally {
    Object.assign(env, { HOUSEHOLD_CODE: TEST_BINDINGS.HOUSEHOLD_CODE });
  }
});

test('a face belongs to the person, on every device of theirs, and can be changed', async () => {
  const phone = await signIn('Phone');
  const tablet = await signIn('Tablet');
  const faceOn = async ({ token }: { token: string }) =>
    (await (await call('GET', '/devices/me', { token })).json<{ face?: string }>()).face;
  const choose = (face: string) =>
    call('PUT', '/devices/me/face', { token: phone.token, body: { face } });

  expect((await choose('wavy')).status).toBe(409);
  await call('PUT', '/devices/me', { token: phone.token, body: { person: 'laura' } });
  expect(await faceOn(phone)).toBeUndefined();
  for (const face of ['wavy', 'hooded']) expect((await choose(face)).status).toBe(204);
  expect((await choose('nobody')).status).toBe(422);
  expect(await faceOn(phone)).toBe('hooded');
  expect(await faceOn(tablet)).toBeUndefined();
  await call('PUT', '/devices/me', { token: tablet.token, body: { person: 'laura' } });
  expect(await faceOn(tablet)).toBe('hooded');
});
