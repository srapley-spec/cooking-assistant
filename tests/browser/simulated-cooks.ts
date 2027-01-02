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
      for (const { item, quantity } of (ingredients ?? []).filter(({ again }) => !again)) {
        await expect(at).toContainText(item);
        if (quantity !== undefined) await expect(at).toContainText(String(quantity));
      }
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
      async ({ endText }, at) => {
        await expect(at.getByText(/ left, until \d\d:\d\d/)).toBeVisible();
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
