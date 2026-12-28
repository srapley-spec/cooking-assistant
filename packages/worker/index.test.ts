import { exports } from 'cloudflare:workers';
import { isApiError } from '@cooking-assistant/core';
import { expect, test } from 'vitest';

const ORIGIN = 'https://example.test';

test('an address under the API that does not exist answers with the error envelope', async () => {
  const response = await exports.default.fetch(`${ORIGIN}/api/v1/nothing-here`);
  expect(response.status).toBe(404);
  const body = await response.json();
  expect(isApiError(body)).toBe(true);
  expect(body).toMatchObject({ error: { code: 'not-found' } });
});

test('any other address is answered from the site files', async () => {
  const response = await exports.default.fetch(`${ORIGIN}/`);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toContain('text/html');
});
