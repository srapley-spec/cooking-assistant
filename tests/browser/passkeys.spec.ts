import { expect, test, type Page } from '@playwright/test';
import { openFilter } from './cards.ts';
import { agreed, signedInWith, type ContractWorker } from './contract-worker.ts';
import { needsPretendPhone, pretendPhone } from './pretend-phone.ts';
import { expectSoundScreen } from './screen.ts';

const HOST = 'localhost';
const USE = 'Use Face ID or Touch ID';
const CODE = 'Sign in another way';
const ADD = 'Add Face ID or Touch ID';

interface Question {
  v: 1;
  options: { rpId?: string; rp?: object };
}
interface Lists {
  needsProof: boolean;
}
/** The agreed answers, with questions for the address these tests run at and a token that can be sent. */
function answerHere(worker: ContractWorker): void {
  const signIn = agreed<Question>('passkeys-sign-in-options');
  signIn.options.rpId = HOST;
  worker.answer('passkeys-sign-in-options', { status: 200, body: signIn });
  const add = agreed<Question>('passkeys-options');
  add.options.rp = { ...add.options.rp, id: HOST };
  worker.answer('passkeys-options', { status: 200, body: add });
  for (const name of ['devices-sign-in', 'passkeys-sign-in']) {
    const body = { ...agreed<object>(name), token: 'example-token' };
    worker.answer(name, { status: 201, body });
  }
}

/** This device is one person's, and signed in just now unless `needsCode`. */
async function ownDevice(page: Page, needsCode = false): Promise<ContractWorker> {
  const worker = await signedInWith(page);
  answerHere(worker);
  const list = { ...agreed<Lists>('passkeys-list'), needsProof: needsCode, passkeys: [] };
  worker.answer('passkeys-list', { status: 200, body: list });
  const me = { ...agreed<object>('devices-me-read'), person: 'sam' };
  worker.answer('devices-me-read', { status: 200, body: me });
  return worker;
}

async function signedOut(page: Page): Promise<ContractWorker> {
  const worker = await signedInWith(page);
  await page.addInitScript(`if (location.pathname === '/sign-in/') localStorage.clear();`);
  answerHere(worker);
  return worker;
}

async function typeTheCode(page: Page, person: string): Promise<void> {
  const instead = page.getByRole('button', { name: CODE });
  const field = page.getByLabel('Household code');
  await expect(instead.or(field)).toBeVisible();
  if (await instead.isVisible()) await instead.click();
  await field.fill('the household code');
  await page.getByLabel('Name for this device').fill('Example phone');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('button', { name: person }).click();
}

test('a device without passkeys is offered only typing', async ({ page }) => {
  await signedOut(page);
  await page.goto('/sign-in/');
  await expect(page.getByLabel('Household code')).toBeVisible();
  await expect(page.getByRole('button', { name: USE })).toHaveCount(0);
  await typeTheCode(page, 'Sam');
  await expect(page).toHaveURL('/');
});

test('every way in is listed, and each takes a second press to remove', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto('/people/');
  await page.getByRole('link', { name: 'Face ID and signed-in devices' }).click();
  await expect(page.getByText('Sam, from iPhone', { exact: true })).toBeVisible();
  await expect(page.getByText('assistant.example.test', { exact: true })).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Remove Sam, from iPhone' }).click();
  expect(worker.sentTo('DELETE', '/passkeys/passkey-1')).toHaveLength(0);
  await page.getByRole('button', { name: 'Yes, remove this passkey' }).click();
  await expect.poll(() => worker.sentTo('DELETE', '/passkeys/passkey-1')).toHaveLength(1);
  await page.getByRole('button', { name: 'Sign out here' }).click();
  await page.getByRole('button', { name: 'Yes, sign out here' }).click();
  await expect(page.getByLabel('Household code')).toBeVisible();
  expect(worker.sentTo('DELETE', '/devices/device-1')).toHaveLength(1);
});

test('a person’s page has their picture, their options and signing out', async ({ page }) => {
  const worker = await ownDevice(page);
  await page.goto('/devices/');
  const me = page.getByRole('region', { name: 'Signed in', exact: true });
  await expect(me.getByRole('heading', { name: 'Sam' })).toBeVisible();
  await expect(me.getByRole('button', { name: 'Sign out here' })).toBeVisible();
  await expect(page.getByRole('link', { name: /How you like things/ })).toHaveAttribute(
    'href',
    '/people/?id=sam',
  );
  worker.answer('devices-me-read', {
    status: 200,
    body: { ...agreed<object>('devices-me-with-face'), person: 'sam' },
  });
  await me.getByRole('button', { name: 'Hood' }).click();
  await expect(me.getByRole('button', { name: 'Hood' })).toHaveAttribute('aria-pressed', 'true');
  expect(worker.sentTo('PUT', '/devices/me/face')).toEqual([{ face: 'hooded' }]);
  await expectSoundScreen(page);
});

test('while a picture is being saved no other can be tapped and lost', async ({ page }) => {
  const worker = await ownDevice(page);
  let save = (): void => undefined;
  const held = new Promise<void>((resolve) => (save = resolve));
  await page.route('**/devices/me/face', async (route) => {
    await held;
    await worker.handle(route);
  });
  await page.goto('/devices/');
  const picture = (name: string) => page.getByRole('button', { name, exact: true });
  await picture('Hood').click();
  await expect(picture('Glasses')).toBeDisabled();
  save();
  await picture('Glasses').click();
  await expect
    .poll(() => worker.sentTo('PUT', '/devices/me/face'))
    .toEqual([{ face: 'hooded' }, { face: 'tousled' }]);
});

test('list or cards is one choice, on a person’s page and in Recipes', async ({ page }) => {
  await signedInWith(page);
  const on = (name: string) => page.getByRole('button', { name, exact: true, pressed: true });
  const choose = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await page.goto('/devices/');
  await expect(on('List')).toBeVisible();
  await choose('Cards');
  await expect(on('Cards')).toBeVisible();
  await page.goto('/recipes/');
  await openFilter(page);
  await expect(on('Cards')).toBeVisible();
  await choose('List');
  await choose('Cards');
  // Changed on the other page, then Back to Recipes, whose address must not hold the old choice.
  await page.goto('/devices/');
  await expect(on('Cards')).toBeVisible();
  await choose('List');
  await page.goBack();
  await expect(page).toHaveURL('/recipes/');
  await openFilter(page);
  await expect(on('List')).toBeVisible();
});

test('a page brought back as it was left shows list or cards as chosen since', async ({ page }) => {
  await signedInWith(page);
  for (const path of ['/recipes/', '/devices/']) {
    await page.goto(path);
    if (path === '/recipes/') await openFilter(page);
    const on = (name: string) => page.getByRole('button', { name, exact: true, pressed: true });
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await page.evaluate(`
      localStorage.setItem('recipes-layout', '"cards"');
      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    `);
    await expect(on('Cards')).toBeVisible();
  }
});

test('another tab shows list or cards as soon as it is chosen in this one', async ({ page }) => {
  await signedInWith(page);
  const other = await page.context().newPage();
  await signedInWith(other);
  await other.goto('/recipes/');
  await openFilter(other);
  await expect(
    other.getByRole('button', { name: 'List', exact: true, pressed: true }),
  ).toBeVisible();
  await page.goto('/devices/');
  await page.getByRole('button', { name: 'Cards', exact: true }).click();
  await expect(
    other.getByRole('button', { name: 'Cards', exact: true, pressed: true }),
  ).toBeVisible();
});

test('a shared device has no picture to choose, and can sign out', async ({ page }) => {
  await signedInWith(page);
  await page.goto('/devices/');
  await expect(page.getByRole('button', { name: 'Sign out here' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Your picture' })).toHaveCount(0);
});

test.describe('on a device with passkeys', () => {
  needsPretendPhone();

  test('after the code, one can be set up, and it then signs in by itself', async ({ page }) => {
    const phone = await pretendPhone(page);
    const worker = await signedOut(page);
    await page.goto('/sign-in/');
    await expect(page.getByRole('button', { name: USE })).toBeVisible();
    await expectSoundScreen(page);
    await typeTheCode(page, 'Sam');
    await expectSoundScreen(page);
    await page.getByRole('button', { name: 'Set up Face ID or Touch ID' }).click();
    await expect(page).toHaveURL('/');
    expect(await phone.passkeys()).toBe(1);
    expect(worker.sentTo('POST', '/passkeys')).toMatchObject([
      { response: { type: 'public-key', response: {} } },
    ]);

    await page.goto('/sign-in/');
    await page.getByRole('button', { name: USE }).click();
    await expect(page).toHaveURL('/');
    expect(worker.sentTo('POST', '/passkeys/sign-in')).toMatchObject([
      { name: 'Browser', response: { type: 'public-key' } },
    ]);
  });

  test('it can be left for later, and a shared device is not asked', async ({ page }) => {
    const phone = await pretendPhone(page);
    await signedOut(page);
    await page.goto('/sign-in/');
    await typeTheCode(page, 'Sam');
    await page.getByRole('button', { name: 'Not now' }).click();
    await expect(page).toHaveURL('/');
    await page.goto('/sign-in/');
    await typeTheCode(page, 'Shared');
    await expect(page).toHaveURL('/');
    expect(await phone.passkeys()).toBe(0);
  });

  test('turned down or refused, it says so and the code still works', async ({ page }) => {
    const phone = await pretendPhone(page);
    const worker = await signedOut(page);
    worker.answer('passkeys-sign-in', 'unauthorised');
    await page.goto('/sign-in/');
    await typeTheCode(page, 'Sam');
    await page.getByRole('button', { name: 'Set up Face ID or Touch ID' }).click();
    await expect(page).toHaveURL('/');
    await page.goto('/sign-in/');
    await page.getByRole('button', { name: USE }).click();
    await expect(page.getByRole('status')).toContainText('does not open this app');
    await phone.refuse();
    await page.getByRole('button', { name: USE }).click();
    await expect(page.getByRole('status')).toContainText('No passkey was used');
    await typeTheCode(page, 'Shared');
    await expect(page).toHaveURL('/');
  });
});

test.describe('adding a passkey later', () => {
  needsPretendPhone();

  test('one can be added later, with the code if signing in was a while ago', async ({ page }) => {
    const phone = await pretendPhone(page);
    const worker = await ownDevice(page, true);
    await page.goto('/devices/');
    await expectSoundScreen(page);
    worker.answer('passkeys-options', 'wrong-code');
    await page.getByLabel('Household code, to add or invite').fill('wrong');
    await page.getByRole('button', { name: ADD }).click();
    await expect(page.getByRole('status').first()).toContainText('That code is not right');
    answerHere(worker);
    await page.getByRole('button', { name: ADD }).click();
    await expect.poll(() => phone.passkeys()).toBe(1);
    expect(worker.sentTo('POST', '/passkeys/options')).toEqual([
      { code: 'wrong' },
      { code: 'wrong' },
    ]);
  });

  test('just after signing in no code is asked for', async ({ page }) => {
    const phone = await pretendPhone(page);
    await ownDevice(page);
    await page.goto('/devices/');
    await page.getByRole('button', { name: ADD }).click();
    await expect.poll(() => phone.passkeys()).toBe(1);
  });
});

test('a way in with a long name keeps its words readable beside its button', async ({ page }) => {
  const worker = await signedInWith(page);
  const list = agreed<Lists & { passkeys: { name: string }[] }>('passkeys-list');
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
