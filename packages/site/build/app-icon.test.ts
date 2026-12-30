import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { APPEARANCES, appIcon } from './app-icon.ts';
import { HEAD_COLOURS } from './icon-heads.ts';
import site from '../site.config.json' with { type: 'json' };
import type { DesignTokens } from './tokens-to-css.ts';

const tokens = JSON.parse(
  readFileSync(new URL(`../${site.tokens}`, import.meta.url), 'utf8'),
) as DesignTokens;
const colour = (name: string, theme: 'light' | 'dark'): string =>
  tokens.color.tokens.find((token) => token.name === name)?.value[theme] ?? '';
const coloursIn = (drawing: string): string[] => [
  ...new Set([...drawing.matchAll(/#[0-9a-f]{6}/gi)].map(([found]) => found)),
];

test('every colour in the icon is a design token, or one the heads list as their own', () => {
  const known = [
    ...tokens.color.tokens.flatMap(({ value }) => [value.light, value.dark]),
    ...Object.values(HEAD_COLOURS).flat(),
  ];
  for (const appearance of ['light', 'dark'] as const) {
    expect(known).toEqual(expect.arrayContaining(coloursIn(appIcon(tokens, appearance))));
  }
});

test('the ground is paper and the pot the accent, in the theme of the appearance', () => {
  for (const theme of ['light', 'dark'] as const) {
    const drawing = appIcon(tokens, theme);
    expect(drawing).toContain(
      `<rect width="1024" height="1024" fill="${colour('icon-ground', theme)}"/>`,
    );
    expect(drawing).toContain(`fill="${colour('icon-pot', theme)}"`);
  }
});

test('the heart is cut out of the pot: it is the colour of the ground', () => {
  expect(appIcon(tokens, 'light')).toMatch(
    new RegExp(
      `<path transform="translate[^>]*fill="${colour('icon-ground', 'light')}"/>\\n</svg>`,
    ),
  );
});

test('on a dark ground each head has a light edge, and on a light one none', () => {
  expect(appIcon(tokens, 'light')).not.toContain('<filter');
  for (const appearance of ['dark', 'tinted'] as const) {
    const drawing = appIcon(tokens, appearance);
    expect(drawing).toContain('<filter id="edge"');
    expect(drawing.match(/<g filter="url\(#edge\)">/g)).toHaveLength(3);
  }
  expect(appIcon(tokens, 'dark')).toContain(`flood-color="${colour('icon-ink', 'dark')}"`);
});

test('the tinted icon has no colour in it, only greys', () => {
  const colours = coloursIn(appIcon(tokens, 'tinted'));
  expect(colours.length).toBeGreaterThan(1);
  for (const grey of colours) expect(grey).toMatch(/^#([0-9a-f]{2})\1\1$/);
});

test('a changed token changes the icon, so nothing in it is a copy', () => {
  const changed: DesignTokens = {
    ...tokens,
    color: {
      tokens: tokens.color.tokens.map((token) =>
        token.name === 'icon-pot'
          ? { ...token, value: { light: '#123456', dark: '#654321' } }
          : token,
      ),
    },
  };
  expect(coloursIn(appIcon(changed, 'light'))).toContain('#123456');
  expect(coloursIn(appIcon(changed, 'dark'))).toContain('#654321');
});

test('a token that is missing stops the build and is named', () => {
  expect(() => appIcon({ ...tokens, color: { tokens: [] } }, 'light')).toThrow(
    /no colour called \w+/,
  );
});

test.each(APPEARANCES)(
  'the %s icon fills the whole square, for the system to cut',
  (appearance) => {
    expect(appIcon(tokens, appearance)).toMatch(
      /^<svg [^>]*viewBox="0 0 1024 1024">\n<rect width="1024" height="1024"/,
    );
  },
);
