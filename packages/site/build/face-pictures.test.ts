import { readFileSync } from 'node:fs';
import { FACES } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import site from '../site.config.json' with { type: 'json' };
import { facePictures } from './face-pictures.ts';
import type { DesignTokens } from './tokens-to-css.ts';

const tokens = JSON.parse(
  readFileSync(new URL(`../${site.tokens}`, import.meta.url), 'utf8'),
) as DesignTokens;

test('every face is a picture of its own', () => {
  const pictures = facePictures(tokens);
  expect(Object.keys(pictures)).toEqual([...FACES]);
  expect(new Set(Object.values(pictures)).size).toBe(FACES.length);
  for (const picture of Object.values(pictures)) {
    const [kind, drawing = ''] = picture.split(',');
    expect(kind).toBe('data:image/svg+xml');
    expect(decodeURIComponent(drawing)).toMatch(/^<svg xmlns=.*<\/svg>$/);
  }
});
