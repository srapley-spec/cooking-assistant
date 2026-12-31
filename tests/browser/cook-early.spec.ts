import { expect, test } from '@playwright/test';
import { inventCook, inventWorker, signIn } from './invented-cook.ts';
import { expectSoundScreen } from './screen.ts';

test('food ready well before the plan needs it offers to move the meal', async ({ page }) => {
  const worker = await inventWorker(page);
  worker.cook = { ...inventCook(), soonerMinutes: 15 };
  await page.goto('/cook/');
  await signIn(page);
  await expect(page.getByText(/^Running early\. You could eat 15 minutes sooner\.$/)).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Eat 15 min earlier' }).click();
  await expect.poll(() => worker.asked).toContainEqual({ action: 'shift', body: { minutes: -15 } });
});
