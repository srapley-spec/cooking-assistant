/**
 * Shows the real Cook screen what the Worker said at a few moments of each simulated cook of one
 * dish (tests/simulate/shown/, kept by packages/worker/test/simulate/shown.test.ts), and holds the
 * screen to tests/simulate/shown-expectations.json. On the phone only, so that it stays quick.
 */
import { readdirSync, readFileSync } from 'node:fs';
import type { CookState } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import list from '../simulate/shown-expectations.json' with { type: 'json' };
import { inventWorker, signIn } from './invented-cook.ts';
import { shownChecks } from './simulated-cooks.ts';

interface ShownCook {
  meal: { id: string; says: string };
  moments: { at: string; state: CookState }[];
}

const FOLDER = new URL('../simulate/shown/', import.meta.url);
const cooks = readdirSync(FOLDER)
  .filter((file) => file.endsWith('.json'))
  .map((file) => JSON.parse(readFileSync(new URL(file, FOLDER), 'utf8')) as ShownCook);

test.use({ timezoneId: 'Europe/London' });

/** The time of day as the screen writes it. */
const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/London',
  });

test('every expectation of the screen has a check, and every check an expectation', () => {
  expect(Object.keys(shownChecks).sort()).toEqual(list.expectations.map(({ id }) => id).sort());
});

for (const { meal, moments } of cooks) {
  test(`the Cook screen through a simulated cook: ${meal.id}`, async ({ page }, { project }) => {
    test.skip(!project.name.endsWith('-phone'), 'The phone is where a cook is followed');
    const worker = await inventWorker(page);
    const [first] = moments;
    if (!first) throw new Error(`${meal.id} has no moments`);
    worker.cook = first.state;
    await page.clock.install({ time: new Date(first.state.now) });
    await page.goto('/cook/');
    await signIn(page);
    const rows = page.getByRole('list', { name: 'Steps' }).locator('> li');
    for (const { at, state } of moments) {
      worker.cook = state;
      await page.clock.setFixedTime(new Date(state.now));
      worker.tell();
      // The screen shows the time of what it was last told, so this waits for it to have caught up.
      await expect(page.getByText(clock(state.now), { exact: true }).first()).toBeVisible();
      for (const { id, says } of list.expectations) {
        await test.step(`${at}: ${says}`, async () => {
          await shownChecks[id]?.({ page, state, row: (index) => rows.nth(index) });
        });
      }
    }
  });
}
