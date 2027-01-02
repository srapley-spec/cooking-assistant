/** What the Cook screen has to show at each moment of a simulated cook, one check for each line of tests/simulate/shown-expectations.json. */
import type { CookState, CookStep } from '@cooking-assistant/core';
import { expect, type Locator, type Page } from '@playwright/test';

export interface Shown {
  page: Page;
  state: CookState;
  /** The row of each step, in the order the Worker lists them. */
  row: (index: number) => Locator;
}

export type ShownCheck = (shown: Shown) => Promise<void>;

const MINUTE = 60_000;
/** Units written against the number, as in 175g. Any other takes a space, as in 1 tsp. */
const CLOSE_UNITS = ['g', 'kg', 'ml', 'l'];
const FRACTIONS: [number, string][] = [
  [0.25, '¼'],
  [1 / 3, '⅓'],
  [0.5, '½'],
  [2 / 3, '⅔'],
  [0.75, '¾'],
];

/** The time of day as the screen writes it. */
export const clock = (iso: string): string =>
  new Date(iso).toLocaleTimeString('en-GB', {
    ...{ hour: '2-digit', minute: '2-digit' },
    timeZone: 'Europe/London',
  });

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A number as a cook reads it: 0.5 of a spoon is ½, and 125 of anything is 125. */
function numeral(quantity: number): string {
  const whole = Math.floor(quantity);
  const [, glyph] = FRACTIONS.find(([part]) => Math.abs(quantity - whole - part) < 0.01) ?? [];
  if (!glyph) return String(Number(quantity.toFixed(2)));
  return whole === 0 ? glyph : `${whole}${glyph}`;
}

type Used = NonNullable<CookStep['ingredients']>[number];

/**
 * The whole line an ingredient has to be shown as, and nothing else: its number, its unit and its
 * name together, so that 1250g, or 125 with no unit, is not taken for 125g.
 */
function lineOf({ item, quantity, unit, amount }: Used): RegExp {
  const name = `${literal(item)}(, in all)?`;
  if (quantity === undefined) return new RegExp(`^${name}${amount ? `, ${literal(amount)}` : ''}$`);
  const space = unit !== undefined && CLOSE_UNITS.includes(unit) ? '' : ' ';
  const measure = unit === undefined ? '' : `${space}${literal(unit)}`;
  return new RegExp(`^${literal(numeral(quantity))}${measure} ${name}$`);
}

const isOpen = ({ status }: CookStep) => status !== 'done' && status !== 'skipped';
const isTimer = ({ kind }: CookStep) => kind === 'fixed' || kind === 'hold';
const isRunning = ({ status }: CookStep) => status === 'under-way';
const hasProbe = ({ steps }: CookState) => steps.some(({ kind }) => kind === 'probe');

/** Runs one look at every step that is so, with its row. */
async function eachStep(
  { state, row }: Shown,
  isSo: (step: CookStep) => boolean,
  look: (step: CookStep, at: Locator) => Promise<void>,
): Promise<void> {
  for (const [index, step] of state.steps.entries()) {
    if (isSo(step)) await look(step, row(index));
  }
}

export const shownChecks: Record<string, ShownCheck> = {
  'steps-in-written-order': async (shown) => {
    await expect(shown.page.getByRole('list', { name: 'Steps' }).locator('> li')).toHaveCount(
      shown.state.steps.length,
    );
    await eachStep(
      shown,
      () => true,
      async ({ text }, at) => expect(at).toContainText(text),
    );
  },
  'amounts-on-steps': (shown) =>
    eachStep(shown, isOpen, async ({ ingredients }, at) => {
      // What a step uses again was shown, with its amount, on the step that used it first.
      for (const used of (ingredients ?? []).filter(({ again }) => !again)) {
        await expect(at.getByText(lineOf(used))).toBeVisible();
      }
    }),
  'oven-setting-on-step': (shown) =>
    eachStep(
      shown,
      (step) => isOpen(step) && step.setting !== undefined,
      async ({ setting }, at) =>
        expect(
          at.getByText(`${setting?.temperature}°C ${setting?.mode}`, { exact: true }),
        ).toBeVisible(),
    ),
  'method-on-step': (shown) =>
    eachStep(shown, isOpen, async ({ method }, at) => {
      for (const line of method ?? []) await expect(at).toContainText(line);
    }),
  'done-on-every-step': (shown) =>
    eachStep(shown, isOpen, async ({ text }, at) =>
      expect(at.getByRole('button', { name: `Done: ${text}` })).toBeVisible(),
    ),
  'timer-waits-for-start': (shown) =>
    eachStep(
      shown,
      (step) => isTimer(step) && step.status === 'not-started',
      async ({ text }, at) => {
        await expect(at.getByRole('button', { name: `Start the timer: ${text}` })).toBeVisible();
        await expect(at.getByText(/ left, until /)).toHaveCount(0);
      },
    ),
  'running-timer-counts': (shown) =>
    eachStep(
      shown,
      (step) => isTimer(step) && isRunning(step),
      async ({ end, endText }, at) => {
        // The screen's clock runs on a little from the moment it was told, so a minute either way.
        const left = Math.round((Date.parse(end) - Date.parse(shown.state.now)) / MINUTE);
        const counts = [left - 1, left, left + 1].map((minutes) => `${minutes} minutes?`);
        const wording = new RegExp(`^(${counts.join('|')}) left, until ${clock(end)}$`);
        await expect(at.getByText(wording)).toBeVisible();
        if (endText) await expect(at).toContainText(`When the time is up: ${endText}`);
      },
    ),
  'no-kitchen-warning': async ({ page, state }) => {
    if (!hasProbe(state))
      await expect(page.getByText(/No readings from the kitchen/)).toHaveCount(0);
  },
  'never-late': async ({ page }) => {
    await expect(page.getByText(/running late|behind/i)).toHaveCount(0);
  },
  'problem-told': async ({ page, state }) => {
    for (const { message } of state.problems) await expect(page.getByText(message)).toBeVisible();
  },
  'progress-counted': async ({ page, state }) => {
    const done = state.steps.filter((step) => !isOpen(step)).length;
    await expect(page.getByText(`${done} of ${state.steps.length} done`)).toBeVisible();
  },
};
