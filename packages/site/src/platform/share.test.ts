import { expect, test, vi } from 'vitest';
import { share } from './share.ts';

const URL_TO_SEND = 'https://app.example.test/join/#example';

test('a link is offered to other apps where a device can, and copied where it cannot', async () => {
  const offer = vi.fn(() => Promise.resolve());
  const writeText = vi.fn(() => Promise.resolve());
  const both = { share: offer, clipboard: { writeText } };
  expect(await share(both, 'Join', URL_TO_SEND)).toEqual({ ok: true, value: { copied: false } });
  expect(offer).toHaveBeenCalledWith({ title: 'Join', url: URL_TO_SEND });
  expect(writeText).not.toHaveBeenCalled();
  const copied = await share({ clipboard: { writeText } }, 'Join', URL_TO_SEND);
  expect(copied).toEqual({ ok: true, value: { copied: true } });
  expect(writeText).toHaveBeenCalledWith(URL_TO_SEND);
});

test('closing the list of apps, or having neither, says that nothing was sent', async () => {
  const closed = { share: () => Promise.reject(new Error('closed')) };
  expect(await share(closed, 'Join', URL_TO_SEND)).toMatchObject({ ok: false, reason: 'denied' });
  expect(await share({}, 'Join', URL_TO_SEND)).toMatchObject({ reason: 'unavailable' });
});
