import { expect, test, type Page } from '@playwright/test';
import { inventWorker, signIn } from './invented-cook.ts';
import { inventMeal } from './invented-meal.ts';
import { expectSoundScreen } from './screen.ts';

const control = {
  modes: ['fan', 'grill'],
  temperature: { min: 30, max: 250 },
  blocked: null,
  order: null,
};
const silent = { reported: null, expected: null, matches: null };

async function open(page: Page) {
  const worker = await inventWorker(page);
  worker.cook = {
    ...inventMeal(),
    ovens: [
      { ...silent, id: 'main-oven', control: { ...control, blocked: 'unreachable' } },
      { ...silent, id: 'small-oven', expected: { mode: 'fan', temperature: 180 }, control },
    ],
  };
  await page.goto('/cook/');
  await signIn(page);
  await expect(page.getByText('It cannot be reached from home. Set it by hand.')).toBeVisible();
  return worker;
}
const sentTo = (asked: { action: string; body: unknown }[]) =>
  asked.filter(({ action }) => action.startsWith('ovens/'));

test('an oven is set only by the button that says what will be sent', async ({ page }) => {
  const worker = await open(page);
  await expect(page.getByRole('button', { name: 'Set or stop main oven' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Set or stop small oven' }).click();
  await expect(page.getByRole('button', { name: 'Set small oven to 180°C fan' })).toBeEnabled();
  await page.getByLabel('Temperature, °C').fill('300');
  await expect(page.getByRole('button', { name: 'Set small oven', exact: true })).toBeDisabled();
  await page.getByLabel('Temperature, °C').fill('200');
  await page.getByLabel('Mode').selectOption('Grill');
  await expectSoundScreen(page);
  expect(sentTo(worker.asked)).toEqual([]);
  await page.getByRole('button', { name: 'Set small oven to 200°C grill' }).click();
  await expect
    .poll(() => sentTo(worker.asked))
    .toEqual([
      { action: 'ovens/small-oven', body: { do: 'set', mode: 'grill', temperature: 200 } },
    ]);
  await expect(page.getByLabel('Mode')).toHaveCount(0);
});

test('an oven can be stopped', async ({ page }) => {
  const worker = await open(page);
  await page.getByRole('button', { name: 'Set or stop small oven' }).click();
  await page.getByRole('button', { name: 'Stop small oven', exact: true }).click();
  await expect
    .poll(() => sentTo(worker.asked))
    .toEqual([{ action: 'ovens/small-oven', body: { do: 'stop' } }]);
});
