import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { ROOT, readJson, toolConfig } from '../lib/config.ts';
import { drawnInMargin, pngHeader, pngRows, type IconConfig } from './pictures.ts';

const { pictures, margin } = toolConfig<IconConfig>('icon');

interface AssetCatalogue {
  images: { filename: string; size: string; appearances?: { value: string }[] }[];
}

test.each(pictures)(
  '$file is square, the size asked for, and not see-through',
  ({ file, size }) => {
    expect(pngHeader(readFileSync(join(ROOT, file)))).toEqual({
      width: size,
      height: size,
      opaque: true,
    });
  },
);

test('the app lists every picture drawn for it, each under its own appearance', () => {
  const folder = 'app/CookingAssistant/Assets.xcassets/AppIcon.appiconset/';
  const { images } = readJson<AssetCatalogue>(`${folder}Contents.json`);
  const listed = images.map(({ filename, size, appearances }) => ({
    file: `${folder}${filename}`,
    appearance: appearances?.[0]?.value ?? 'light',
    size: Number.parseInt(size),
  }));
  expect(listed).toEqual(pictures.filter(({ file }) => file.startsWith(folder)));
});

test('a file that is not a PNG is refused', () => {
  expect(() => pngHeader(Buffer.from('<svg/>'))).toThrow('Not a PNG');
});

test.each(pictures)(
  '$file keeps a margin on every side, so nothing touches the edge',
  ({ file }) => {
    expect(drawnInMargin(readFileSync(join(ROOT, file)), margin)).toBe(0);
  },
);

test('a picture is read pixel by pixel, and a band wide enough to reach the drawing finds it', () => {
  const [picture] = pictures;
  const bytes = readFileSync(join(ROOT, picture?.file ?? ''));
  expect(pngRows(bytes)).toHaveLength(picture?.size ?? 0);
  expect(drawnInMargin(bytes, 0.5)).toBeGreaterThan(0);
});
