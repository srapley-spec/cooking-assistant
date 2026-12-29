import { afterEach, expect, test, vi } from 'vitest';
import { browserPasskeys } from './passkeys.ts';

const QUESTION = { challenge: 'aW52ZW50ZWQ', rpId: 'example.test' };

afterEach(() => vi.unstubAllGlobals());

function inventBrowser(get: () => Promise<unknown>, available = true) {
  const PublicKeyCredential = Object.assign(() => undefined, {
    isUserVerifyingPlatformAuthenticatorAvailable: () => Promise.resolve(available),
  });
  vi.stubGlobal('PublicKeyCredential', PublicKeyCredential);
  vi.stubGlobal('window', { PublicKeyCredential });
  vi.stubGlobal('navigator', { credentials: { get } });
}

test('a browser without passkeys says so, and is not offered any', async () => {
  expect(await browserPasskeys.available()).toBe(false);
  expect(await browserPasskeys.use(QUESTION)).toMatchObject({ ok: false, reason: 'failed' });
});

test('a device that cannot check a face or a finger has none to offer', async () => {
  inventBrowser(() => Promise.resolve(null), false);
  expect(await browserPasskeys.available()).toBe(false);
});

test('turning it down is told apart from it going wrong', async () => {
  inventBrowser(() => Promise.reject(new DOMException('', 'NotAllowedError')));
  expect(await browserPasskeys.available()).toBe(true);
  expect(await browserPasskeys.use(QUESTION)).toMatchObject({ ok: false, reason: 'denied' });
  inventBrowser(() => Promise.reject(new Error('broken')));
  expect(await browserPasskeys.use(QUESTION)).toMatchObject({ ok: false, reason: 'failed' });
});
