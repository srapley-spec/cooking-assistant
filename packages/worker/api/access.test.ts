import { beforeEach, expect, test } from 'vitest';
import { call, fakeOutside, freshStore, house, signIn } from '../test/app.ts';
import type { Access } from './route.ts';
import { ROUTES } from './routes.ts';

beforeEach(async () => {
  fakeOutside();
  await freshStore();
});

const withAccess = (...wanted: Access[]) =>
  ROUTES.filter(({ access }) => wanted.includes(access)).map(({ method, path }) => ({
    method,
    path: path.replaceAll(/:\w+/g, 'made-up'),
  }));

const bodyFor = (method: string) => (method === 'GET' || method === 'DELETE' ? undefined : {});

test.each(withAccess('device', 'house'))(
  '$method $path refuses a caller with no sign-in, a wrong one and the household code',
  async ({ method, path }) => {
    for (const token of [undefined, 'wrong', 'invented-code-for-tests-only']) {
      const response = await call(method, path, { token, body: bodyFor(method) });
      expect(response.status).toBe(401);
    }
  },
);

test.each(withAccess('device'))('$method $path refuses the house secret', async (route) => {
  const response = await house(route.method, route.path, bodyFor(route.method));
  expect(response.status).toBe(401);
});

test.each(withAccess('house'))('$method $path refuses a signed-in device', async (route) => {
  const { token } = await signIn();
  const response = await call(route.method, route.path, { token, body: bodyFor(route.method) });
  expect(response.status).toBe(401);
});

test('only the household code, a passkey, an invite and the ticket open anything without a sign-in', () => {
  const open = ROUTES.filter(({ access }) => access !== 'device' && access !== 'house');
  expect(open.map(({ method, path }) => `${method} ${path}`)).toEqual([
    'POST /devices',
    'POST /passkeys/sign-in/options',
    'POST /passkeys/sign-in',
    'POST /invites/accept',
    'GET /cooks/:id/live',
  ]);
});

test('the house has exactly its four requests', () => {
  expect(withAccess('house')).toHaveLength(4);
});

test('nothing private may be cached on the way', async () => {
  const { token } = await signIn();
  const response = await call('GET', '/devices', { token });
  expect(response.headers.get('cache-control')).toBe('no-store');
});
