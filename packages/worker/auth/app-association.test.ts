import { env, exports } from 'cloudflare:workers';
import { expect, test } from 'vitest';
import { TEST_BINDINGS } from '../test/bindings.ts';
import { APP_ASSOCIATION_PATH } from './app-association.ts';

const ask = () => exports.default.fetch(`${TEST_BINDINGS.PUBLIC_ORIGIN}${APP_ASSOCIATION_PATH}`);

test('Apple is told which app may use this site’s passkeys and open its invites', async () => {
  const response = await ask();
  expect(response.headers.get('content-type')).toContain('application/json');
  expect(await response.json()).toEqual({
    webcredentials: { apps: ['TESTTEAM.test.example.cook'] },
    applinks: {
      details: [{ appIDs: ['TESTTEAM.test.example.cook'], components: [{ '/': '/join/*' }] }],
    },
  });
});

test('until the app exists, no app is named', async () => {
  Object.assign(env, { APNS_TEAM_ID: undefined });
  try {
    expect((await ask()).status).toBe(404);
  } finally {
    Object.assign(env, { APNS_TEAM_ID: TEST_BINDINGS.APNS_TEAM_ID });
  }
});
