import { expect, test, type Page } from '@playwright/test';
import { agreed, signedInWith, signedOutWith, type ContractWorker } from './contract-worker.ts';
import { needsPretendPhone, pretendPhone } from './pretend-phone.ts';
import { expectSoundScreen } from './screen.ts';

const NUMBER = '12345678';

/** Sam's own device, signed in just now unless `needsProof`. */
async function samsPhone(page: Page, needsProof = false): Promise<ContractWorker> {
  const worker = await signedInWith(page);
  const as = (name: string, change: object) =>
    worker.answer(name, { status: 200, body: { ...agreed<object>(name), ...change } });
  as('devices-me-read', { person: 'sam' });
  as('passkeys-list', { needsProof });
  as('passkeys-sign-in-options', {
    options: {
      ...agreed<{ options: object }>('passkeys-sign-in-options').options,
      rpId: 'localhost',
    },
  });
  return worker;
}

test('a link for one person is made and sent, or copied', async ({ page }) => {
  await page.addInitScript(`
    Object.defineProperty(navigator, 'share', { value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: (text) => { window.copied = text; return Promise.resolve(); } },
    });
  `);
  const worker = await samsPhone(page);
  await page.goto('/devices/');
  const make = page.getByRole('button', { name: 'Make a link to send' });
  await expect(make).toBeDisabled();
  await page.getByRole('button', { name: 'Laura', exact: true }).click();
  await make.click();
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByText('Copied. Paste it into a message.')).toBeVisible();
  await expectSoundScreen(page);
  expect(worker.sentTo('POST', '/invites')).toEqual([{ person: 'laura', kind: 'link' }]);
  expect(await page.evaluate('window.copied')).toMatch(/^http.*\/join\/#example-secret$/);
});

test('a number for a shared screen is shown in fours', async ({ page }) => {
  const worker = await samsPhone(page);
  const made = { ...agreed<object>('invites-create'), secret: NUMBER };
  worker.answer('invites-create', { status: 201, body: made });
  await page.goto('/devices/');
  await page.getByRole('button', { name: 'A shared screen' }).click();
  await page.getByRole('button', { name: 'Get a number to type on it' }).click();
  await expect(page.getByText('1234 5678')).toBeVisible();
  await expectSoundScreen(page);
});

test('a shared device is not offered inviting', async ({ page }) => {
  const worker = await samsPhone(page);
  const me = { ...agreed<object>('devices-me-read'), person: 'shared' };
  worker.answer('devices-me-read', { status: 200, body: me });
  await page.goto('/devices/');
  await expect(page.getByRole('heading', { name: 'Signed-in devices' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Let someone in' })).toHaveCount(0);
});

test('a link asks before it is used, then signs in and goes Home', async ({ page }) => {
  const worker = await signedOutWith(page);
  await page.goto('/join/#example-secret');
  await expect(page.getByRole('button', { name: 'Join' })).toBeVisible();
  await expectSoundScreen(page);
  expect(worker.sentTo('POST', '/invites/accept')).toHaveLength(0);
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page).toHaveURL('/');
  expect(worker.sentTo('POST', '/invites/accept')).toMatchObject([{ secret: 'example-secret' }]);
});

test('a used link says so, a newer one can follow it, and one cut short is not tried', async ({
  page,
}) => {
  const worker = await signedOutWith(page);
  worker.answer('invites-accept', 'unauthorised');
  await page.goto('/join/#example-secret');
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByRole('status')).toContainText('has been used or is too old');
  worker.answer('invites-accept', { status: 201, body: agreed('invites-accept') });
  await page.goto('/join/#another-secret');
  await expect(page.getByRole('status')).toBeEmpty();
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page).toHaveURL('/');
  expect(worker.sentTo('POST', '/invites/accept')).toMatchObject([
    { secret: 'example-secret' },
    { secret: 'another-secret' },
  ]);
  await page.evaluate('localStorage.clear()');
  await page.goto('/join/');
  await expect(page.getByText('This link is not complete')).toBeVisible();
});

test('a device that is signed in does not use up a link', async ({ page }) => {
  const worker = await samsPhone(page);
  await page.goto('/join/#example-secret');
  await expect(page.getByText('This device is signed in already')).toBeVisible();
  expect(worker.sentTo('POST', '/invites/accept')).toHaveLength(0);
});

test('a number typed where the code goes signs a screen in', async ({ page }) => {
  const worker = await signedOutWith(page);
  await page.goto('/sign-in/');
  await page.getByLabel('Number from that phone').fill('1234 5678');
  await page.getByLabel('Name for this device').fill('Kitchen screen');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL('/');
  expect(worker.sentTo('POST', '/invites/accept')).toEqual([
    { secret: '1234 5678', name: 'Kitchen screen' },
  ]);
  expect(worker.sentTo('POST', '/devices')).toHaveLength(0);
});

test.describe('with a passkey', () => {
  needsPretendPhone();

  test('somebody who joins by a link is offered Face ID straight away', async ({ page }) => {
    const phone = await pretendPhone(page);
    const worker = await signedOutWith(page);
    const add = agreed<{ options: { rp: object } }>('passkeys-options');
    add.options.rp = { ...add.options.rp, id: 'localhost' };
    worker.answer('passkeys-options', { status: 200, body: add });
    await page.goto('/join/#example-secret');
    await page.getByRole('button', { name: 'Join' }).click();
    await page.getByRole('button', { name: 'Set up Face ID or Touch ID' }).click();
    await expect(page).toHaveURL('/');
    expect(await phone.passkeys()).toBe(1);
  });

  test('closing the app at the offer leaves somebody who joined signed in', async ({ page }) => {
    await pretendPhone(page);
    const worker = await signedOutWith(page);
    await page.goto('/join/#example-secret');
    await page.getByRole('button', { name: 'Join' }).click();
    await expect(page.getByRole('button', { name: 'Not now' })).toBeVisible();
    await page.reload();
    await expect(page.getByText('This device is signed in already')).toBeVisible();
    await page.goto('/devices/');
    await expect(page.getByRole('heading', { name: 'Signed-in devices' })).toBeVisible();
    expect(worker.sentTo('POST', '/invites/accept')).toHaveLength(1);
  });

  test('inviting some time later takes the code where the passkey is not here', async ({
    page,
  }) => {
    await pretendPhone(page);
    const worker = await samsPhone(page, true);
    await page.goto('/devices/');
    await page.getByRole('button', { name: 'Laura', exact: true }).click();
    await page.getByRole('button', { name: 'No Face ID here? Type the household code' }).click();
    const make = page.getByRole('button', { name: 'Make a link to send' });
    await expect(make).toBeDisabled();
    await page.getByLabel('Household code, to add or invite').fill('the household code');
    await make.click();
    await expect(page.getByRole('button', { name: 'Send the link' })).toBeVisible();
    expect(worker.sentTo('POST', '/invites')).toEqual([
      { person: 'laura', kind: 'link', code: 'the household code' },
    ]);
  });
});
