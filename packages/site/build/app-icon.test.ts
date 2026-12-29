import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { APPEARANCES, appIcon } from './app-icon.ts';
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

test('every colour in the icon is one of the design tokens', () => {
  const known = tokens.color.tokens.flatMap(({ value }) => [value.light, value.dark]);
  for (const appearance of ['light', 'dark'] as const) {
    expect(known).toEqual(expect.arrayContaining(coloursIn(appIcon(tokens, appearance))));
  }
});

test('the icon is the accent with paper cards in light, and the dark ground in dark', () => {
  expect(appIcon(tokens, 'light')).toContain(
    `<rect width="1024" height="1024" fill="${colour('ember', 'light')}"/>`,
  );
  expect(appIcon(tokens, 'light')).toContain(`fill="${colour('paper', 'light')}"`);
  expect(appIcon(tokens, 'dark')).toContain(
    `<rect width="1024" height="1024" fill="${colour('paper', 'dark')}"/>`,
  );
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
        token.name === 'ember' ? { ...token, value: { light: '#123456', dark: '#654321' } } : token,
      ),
    },
  };
  expect(coloursIn(appIcon(changed, 'light'))).toContain('#123456');
  expect(coloursIn(appIcon(changed, 'dark'))).toContain('#654321');
});

test('a token that is missing stops the build and is named', () => {
  expect(() => appIcon({ ...tokens, color: { tokens: [] } }, 'light')).toThrow(/ember|paper/);
});

test.each(APPEARANCES)(
  'the %s icon fills the whole square, for the system to cut',
  (appearance) => {
    expect(appIcon(tokens, appearance)).toMatch(
      /^<svg [^>]*viewBox="0 0 1024 1024">\n<rect width="1024" height="1024"/,
    );
  },
);
