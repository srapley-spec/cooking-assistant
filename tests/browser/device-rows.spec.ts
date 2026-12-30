import { expect, test } from '@playwright/test';
import { agreed, signedInWith } from './contract-worker.ts';

interface Lists {
  passkeys: { name: string }[];
}

test('a way in with a long name keeps its words readable beside its button', async ({ page }) => {
  const worker = await signedInWith(page);
  const list = agreed<Lists>('passkeys-list');
  const passkeys = list.passkeys.map((one) => ({ ...one, name: 'A phone with a long name' }));
  worker.answer('passkeys-list', { status: 200, body: { ...list, passkeys } });
  await page.goto('/devices/');
  const row = page.getByRole('listitem').filter({ hasText: 'A phone with a long name' });
  const button = row.getByRole('button', { name: 'Remove Sam, from A phone with a long name' });
  // The row says what of, so the button need not, and is short enough to sit beside it.
  await expect(button).toHaveText('Remove');
  const [words, press] = [
    await row.locator('.row__text').boundingBox(),
    await button.boundingBox(),
  ];
  if (!words || !press) throw new Error('the row and its button are drawn');
  const besideOrBelow = press.x >= words.x + words.width || press.y >= words.y + words.height;
  expect(besideOrBelow).toBe(true);
  expect(words.width).toBeGreaterThanOrEqual(150);
  // The second press is two buttons, one of them long: the words keep their width and the buttons go below.
  await button.click();
  const sure = row.getByRole('button', { name: 'Yes, remove this passkey' });
  const [asked, second] = [await row.locator('.row__text').boundingBox(), await sure.boundingBox()];
  if (!asked || !second) throw new Error('the row and its second press are drawn');
  expect(asked.width).toBeGreaterThanOrEqual(150);
  expect(second.x >= asked.x + asked.width || second.y >= asked.y + asked.height).toBe(true);
});
