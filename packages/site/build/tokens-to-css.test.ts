import { expect, test } from 'vitest';
import { tokensToCss, type DesignTokens } from './tokens-to-css.ts';

const tokens: DesignTokens = {
  color: { tokens: [{ name: 'ground', value: { light: '#fff', dark: '#000' } }] },
  type: {
    families: { plain: 'Example, sans-serif' },
    groups: [
      {
        family: 'plain',
        styles: [{ name: 'big', fontSize: '32px', lineHeight: '40px', fontWeight: 700 }],
      },
    ],
  },
  spacing: { tokens: [{ name: 'gap-1', value: '4px' }] },
  radius: { tokens: [{ name: 'round-1', value: '8px' }] },
  shadow: { tokens: [{ name: 'lift-1', value: '0 1px 0 #000' }] },
};

const [light = '', dark = ''] = tokensToCss(tokens).split('@media');

test('every kind of token becomes a variable', () => {
  expect(light).toContain('--color-ground: #fff;');
  expect(light).toContain('--family-plain: Example, sans-serif;');
  expect(light).toContain('--gap-1: 4px;');
  expect(light).toContain('--round-1: 8px;');
  expect(light).toContain('--lift-1: 0 1px 0 #000;');
});

test('type is sized in rem so it follows the reader text size', () => {
  expect(light).toContain('--type-big: 700 2rem/2.5rem var(--family-plain);');
});

test('the dark theme replaces colours and nothing else', () => {
  expect(dark).toContain('(prefers-color-scheme: dark)');
  expect(dark).toContain('--color-ground: #000;');
  expect(dark).not.toContain('--gap-1');
});

test('tokens with no shadows still become a stylesheet', () => {
  const plain: DesignTokens = { ...tokens };
  delete plain.shadow;
  expect(tokensToCss(plain)).toContain('--round-1: 8px;');
});
