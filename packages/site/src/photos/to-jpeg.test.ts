import { afterEach, expect, test, vi } from 'vitest';
import limits from '../config/photos.json';
import { toJpeg, toKeep } from './to-jpeg.ts';

/** A browser whose pictures come out at the size asked for, in bytes, by quality. */
function inventBrowser(bytesAt: (quality: number) => number) {
  const toDataURL = (_: string, quality: number) =>
    `data:image/jpeg;base64,${'A'.repeat((bytesAt(quality) * 4) / 3)}`;
  const canvas = { getContext: () => ({ drawImage: () => undefined }), toDataURL };
  vi.stubGlobal('document', { createElement: () => canvas });
  vi.stubGlobal('createImageBitmap', () =>
    Promise.resolve({ width: 4000, height: 3000, close: () => undefined }),
  );
}
afterEach(() => void vi.unstubAllGlobals());

const [best = 1] = limits.qualities;

test('a photo too large at the best quality is sent at the next that fits', async () => {
  inventBrowser((quality) => (quality === best ? limits.maxBytes + 3 : 3_000));
  expect((await toJpeg(new Blob())).data).toHaveLength(4_000);
});

test('a photo that is too large however it is written is never sent', async () => {
  inventBrowser(() => limits.maxBytes + 3);
  await expect(toJpeg(new Blob())).rejects.toThrow('too large');
});

test('a photo to keep has a small copy, which fits a limit of its own', async () => {
  const [bestSmall = 1] = limits.small.qualities;
  inventBrowser((quality) => (quality === bestSmall ? limits.small.maxBytes + 3 : 3_000));
  const { image, small } = await toKeep(new Blob());
  expect([image, small].map(({ data }) => data.length)).toEqual([4_000, 4_000]);
});
