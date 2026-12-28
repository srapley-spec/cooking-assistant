import { expect, test } from 'vitest';
import { toBase64 } from '../adapters/github.ts';
import { jpeg, segment } from '../test/jpeg.ts';
import { cleanPhoto } from './jpeg.ts';

const clean = (bytes: Uint8Array) => cleanPhoto({ type: 'image/jpeg', data: toBase64(bytes) });
const wordsIn = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes);

test('everything that says where, when or on what it was taken is removed', () => {
  const cleaned = clean(
    jpeg([
      segment(0xe0, 'JFIF'),
      segment(0xe1, 'Exif: a place'),
      segment(0xed, 'a caption'),
      segment(0xfe, 'a comment'),
    ]),
  );
  expect(cleaned).toEqual(jpeg([segment(0xe0, 'JFIF')]));
});

test('a colour profile is kept, and a list of further pictures is not', () => {
  const profile = segment(0xe2, 'ICC_PROFILE\0colours');
  expect(clean(jpeg([profile, segment(0xe2, 'MPF\0more')]))).toEqual(jpeg([profile]));
});

test('a second picture hidden after the first is removed', () => {
  const hidden = jpeg([segment(0xe1, 'Exif: a place')]);
  expect(clean(Uint8Array.from([...jpeg(), ...hidden]))).toEqual(jpeg());
});

test('metadata between two scans is removed, and picture data that looks like a marker is not', () => {
  const scan = [0xff, 0xda, 0x00, 0x02, 0x01, 0xff, 0x00, 0xff, 0xd0, 0x02];
  const whole = (between: number[]) =>
    Uint8Array.from([0xff, 0xd8, ...scan, ...between, ...scan, 0xff, 0xd9]);
  const cleaned = clean(whole([...segment(0xe1, 'a place')]));
  expect(cleaned).toEqual(whole([]));
  expect(wordsIn(cleaned)).not.toContain('a place');
});

test.each([
  ['not a picture', new TextEncoder().encode('hello')],
  ['cut short', jpeg().slice(0, -2)],
  ['cut short inside a segment', jpeg([segment(0xe0, 'JFIF')]).slice(0, 6)],
  ['without a picture in it', Uint8Array.from([0xff, 0xd8, 0xff, 0xd9])],
  ['empty', new Uint8Array()],
])('a file that is %s is refused', (_, bytes) => {
  expect(() => clean(bytes)).toThrow('could not be read');
});

test('a segment with an impossible length is refused', () => {
  const bytes = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x00, 0xff, 0xd9]);
  expect(() => clean(bytes)).toThrow('could not be read');
});
