import { expect, test } from '@playwright/test';
import { inventWorker, signIn } from './invented-cook.ts';
import { inventMeal } from './invented-meal.ts';
import { expectSoundScreen } from './screen.ts';

test('each probe says what it is in, and can be put in another part or something else', async ({
  page,
}) => {
  const worker = await inventWorker(page);
  worker.cook = inventMeal();
  worker.cook.spareProbes = [
    { number: 1, value: 19.5 },
    { number: 2, value: null },
  ];
  worker.cook.foodKinds = [
    { id: 'example-bird', label: 'Example bird', minimum: 58, hold: { minimum: 58, minutes: 2 } },
  ];
  await page.goto('/cook/');
  await signIn(page);
  const card = page.getByRole('region', { name: 'Which probe is where' });
  await expect(card.getByRole('button', { name: /Probe 1 Not in use 19\.5°/ })).toBeVisible();
  await expect(card.getByRole('button', { name: /Probe \d/ })).toHaveCount(4);
  await card.getByRole('button', { name: /Probe 1/ }).click();
  const save = card.getByRole('button', { name: 'Save' });
  await expect(save).toBeDisabled();
  const where = card.getByLabel('What is probe 1 in?');
  const another = where.locator('option', { hasText: 'Another part in:' }).first();
  await where.selectOption((await another.getAttribute('value')) ?? '');
  await card.getByLabel('Which part, or which piece').fill('Example thigh');
  await card.getByLabel('What kind of food is it?').selectOption('Example bird');
  await card.getByLabel('Target, °C').fill('50');
  await expect(card.getByText('Safe from 58°C for 2 minutes.')).toBeVisible();
  await expect(save).toBeDisabled();
  await card.getByLabel('Target, °C').fill('60');
  await expectSoundScreen(page);
  await save.click();
  await expect
    .poll(() => worker.asked)
    .toContainEqual({
      action: 'probes/1',
      body: {
        place: {
          stepId: expect.any(String) as unknown,
          ...{ label: 'Example thigh', target: 60, food: 'example-bird' },
        },
      },
    });
  await expect(save).toHaveCount(0);
  await card.getByRole('button', { name: /Probe 4/ }).click();
  await card.getByLabel('What is probe 4 in?').selectOption('Not in use');
  await save.click();
  await expect
    .poll(() => worker.asked)
    .toContainEqual({ action: 'probes/4', body: { place: null } });
});
