import { expect, test } from 'vitest';
import { API_ERROR_CODES, apiError, isApiError } from './api-error.ts';

test.each(API_ERROR_CODES)('%s is wrapped in a versioned envelope and recognised', (code) => {
  const body = apiError(code, 'What happened');
  expect(body).toEqual({ v: 1, error: { code, message: 'What happened' } });
  expect(isApiError(body)).toBe(true);
});

test('unknown fields do not stop an error being recognised', () => {
  expect(isApiError({ v: 1, error: { code: 'invalid', message: '', more: 1 }, extra: true })).toBe(
    true,
  );
});

test.each([null, 'invalid', {}, { error: null }, { error: { code: 'made-up' } }])(
  'is not an error envelope: %j',
  (body) => {
    expect(isApiError(body)).toBe(false);
  },
);
