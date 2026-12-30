import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import site from '../site.config.json' with { type: 'json' };
import { tokenColour } from './app-icon.ts';
import { contrast } from './contrast.ts';
import type { DesignTokens } from './tokens-to-css.ts';

const tokens = JSON.parse(
  readFileSync(new URL(site.tokens, new URL('../', import.meta.url)), 'utf8'),
) as DesignTokens;

const THEMES = ['light', 'dark'] as const;
/** What the design system asks for: text, and the edge of a control. */
const TEXT = 4.5;
const EDGE = 3;

const GROUNDS = ['paper', 'surface'];
const TINTS = ['ember-tint', 'herb-tint', 'saffron-tint', 'safety-tint'];
const TABS = ['tab-butter', 'tab-sage', 'tab-blush', 'tab-sky'];
const DISHES = ['dish-1', 'dish-2', 'dish-3', 'dish-4', 'dish-5', 'dish-6'];
const PLOTS = ['plot-1', 'plot-2', 'plot-3', 'plot-4'];

/** Every pair the components put together: what is written, and what it is written on. */
const READ: [string, string[]][] = [
  ['ink', [...GROUNDS, 'surface-sunken', ...TINTS, ...TABS, ...DISHES]],
  ['ink-muted', [...GROUNDS, 'surface-sunken', ...TINTS, ...DISHES]],
  ['ember', [...GROUNDS, 'ember-tint', 'surface-sunken']],
  ['on-ember', ['ember']],
  ['herb', [...GROUNDS, 'herb-tint']],
  ['saffron', [...GROUNDS, 'saffron-tint']],
  ['safety', [...GROUNDS, 'safety-tint']],
  ['paper', ['ink']],
];

const pairs = (list: [string, string[]][]) =>
  THEMES.flatMap((theme) =>
    list.flatMap(([text, grounds]) => grounds.map((ground) => ({ theme, text, ground }))),
  );

test.each(pairs(READ))('$text can be read on $ground in the $theme theme', (pair) => {
  const { theme, text, ground } = pair;
  expect(
    contrast(tokenColour(tokens, text, theme), tokenColour(tokens, ground, theme)),
  ).toBeGreaterThanOrEqual(TEXT);
});

/** What is not read but has to be seen: the edge of a control, and a line of the temperature plot. */
const SEEN: [string, string[]][] = [
  ['line-strong', [...GROUNDS, 'surface-sunken', 'ember-tint', 'saffron-tint', 'dish-1']],
  ...PLOTS.map((plot): [string, string[]] => [plot, ['surface']]),
];

test.each(pairs(SEEN))('$text shows on $ground in the $theme theme', ({ theme, text, ground }) => {
  expect(
    contrast(tokenColour(tokens, text, theme), tokenColour(tokens, ground, theme)),
  ).toBeGreaterThanOrEqual(EDGE);
});

test('contrast is 21 for black on white and 1 for a colour on itself', () => {
  expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21);
  expect(contrast('#B8235A', '#B8235A')).toBe(1);
});
