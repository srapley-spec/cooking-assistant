import { expect, test } from 'vitest';
import { inventRepository } from '../lib/invented-repository.ts';
import { privacyCheck } from './privacy.ts';

const check = privacyCheck({
  ignore: ['ignored.md'],
  equipmentMakes: ['Acme', 'Fire & Co'],
  forbiddenPaths: ['plans/**', '**/kitchen.json'],
  publicData: ['cooks/*.json'],
  privateFields: ['needs'],
  images: ['**/*.jpg'],
  forbiddenImages: ['**/*.heic'],
});

const LITTLE = Buffer.from('II*\0\x08\0\0\0', 'latin1');
const BIG = Buffer.from('MM\0*\0\0\0\x08', 'latin1');

/** A JPEG-like file whose EXIF directory holds one tag. */
function photo(tag: number, header = LITTLE): Buffer {
  const directory = Buffer.alloc(14);
  if (header === LITTLE) {
    directory.writeUInt16LE(1, 0);
    directory.writeUInt16LE(tag, 2);
  } else {
    directory.writeUInt16BE(1, 0);
    directory.writeUInt16BE(tag, 2);
  }
  return Buffer.concat([Buffer.from('\xff\xd8Exif\0\0', 'latin1'), header, directory]);
}

test.each([
  ['docs/a.md', 'fine\nthe Acme oven', { line: 2, message: 'names an equipment make: Acme' }],
  ['docs/a.md', 'by Fire & Co.', { line: 1 }],
  ['plans/a.json', '{}', { path: 'plans/a.json' }],
  ['config/kitchen.json', '{}', { path: 'config/kitchen.json' }],
  ['cooks/a.json', '{"a":[{"needs":1}]}', { message: 'has the private field "needs"' }],
  ['photos/a.heic', '', { path: 'photos/a.heic' }],
  ['photos/A.HEIC', '', { path: 'photos/A.HEIC' }],
  ['photos/A.JPG', photo(0x8825), { path: 'photos/A.JPG' }],
  ['photos/a.jpg', photo(0x8825), { path: 'photos/a.jpg' }],
  ['photos/a.jpg', photo(0x8825, BIG), { path: 'photos/a.jpg' }],
  ['photos/a.jpg', '<x exif:GPSLatitude="1"/>', { path: 'photos/a.jpg' }],
])('%s is refused', (path, contents, problem) => {
  expect(check(inventRepository({ files: { [path]: contents } }))).toMatchObject([problem]);
});

test.each([
  ['docs/a.md', 'Acmeism is not a make'],
  ['ignored.md', 'Acme'],
  ['docs/a.json', '{"needs":1}'],
  ['photos/a.jpg', photo(0x0112)],
  ['photos/a.jpg', LITTLE],
])('%s is allowed', (path, contents) => {
  expect(check(inventRepository({ files: { [path]: contents } }))).toEqual([]);
});
