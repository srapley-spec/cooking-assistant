import { expect, test } from '@playwright/test';
import { agreed, signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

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

/**
 * Run in the page, which these tests have no types for: the row is made just too narrow for its
 * buttons and a readable width of words side by side, which is where the words used to be squeezed.
 */
const NARROW_THE_ROW = `(() => {
  const row = document.querySelector('.removable');
  const buttons = row.querySelector('.removable__actions').getBoundingClientRect().width;
  row.style.boxSizing = 'border-box';
  row.style.width = buttons + 100 + 'px';
})()`;

test('where the buttons leave too little room beside them, the words keep theirs', async ({
  page,
}) => {
  await signedInWith(page);
  await page.goto('/devices/');
  const row = page.locator('.removable').first();
  await row.getByRole('button').click();
  await expect(row.getByRole('button', { name: 'Keep' })).toBeVisible();
  await page.evaluate(NARROW_THE_ROW);
  const [words, whole] = [await row.locator('.row__text').boundingBox(), await row.boundingBox()];
  if (!words || !whole) throw new Error('the row and its words are drawn');
  // Not the 100 pixels left beside the buttons: the buttons have gone below, and the words have the row.
  expect(words.width).toBeGreaterThanOrEqual(150);
});

test('whether alerts are read out is chosen here too, and is remembered', async ({ page }) => {
  await signedInWith(page);
  await page.goto('/devices/');
  const voice = page.getByRole('switch', { name: 'Read instructions out loud' });
  await expect(voice).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByText('Timers and probes make a short sound')).toBeVisible();
  await voice.click();
  await expect(page.getByText('Each alert is read out on this device')).toBeVisible();
  await expectSoundScreen(page);
  await page.reload();
  await expect(voice).toHaveAttribute('aria-checked', 'true');
});
