/** What the device does around a cook: alerts, notifications, and what it keeps. */
import { expect, test, type Page } from '@playwright/test';
import { inventFrame } from './app-frame.ts';
import { inventWorker, signIn } from './invented-cook.ts';
import { inventMeal } from './invented-meal.ts';
import { openStep } from './open-step.ts';

const PARSNIPS = 'Put the example parsnips in the oven';
const MINUTE = 60_000;

/** A meal with one alert, due this long from now. */
function mealWithAlert(milliseconds: number) {
  const meal = inventMeal();
  const stepIds = meal.steps.filter(({ text }) => text === PARSNIPS).map(({ id }) => id);
  const due = new Date(Date.parse(meal.now) + milliseconds).toISOString();
  return { ...meal, alerts: [{ id: 'a-1', text: PARSNIPS, due, stepIds, spokenBy: null }] };
}

/** Counts the notes the page plays, as nothing here can listen. A test machine may have no sound. */
async function inventSound(page: Page): Promise<() => Promise<number>> {
  await page.addInitScript(
    `window.notes = 0;
     Object.defineProperty(AudioContext.prototype, 'state', { get: () => 'running' });
     AudioContext.prototype.resume = () => Promise.resolve();
     const start = OscillatorNode.prototype.start;
     OscillatorNode.prototype.start = function (at) { window.notes += 1; start.call(this, at); };`,
  );
  return () => page.evaluate<number>('window.notes');
}

const voiceSwitch = (page: Page) =>
  page.getByRole('switch', { name: 'Read instructions out loud' });

async function open(page: Page, cook = mealWithAlert(2 * MINUTE)) {
  const worker = await inventWorker(page);
  worker.cook = cook;
  await page.goto('/cook/');
  await signIn(page);
  await expect(page.getByText(PARSNIPS).first()).toBeVisible();
  return worker;
}

/** Replaces the browser's voice with one that says everything at once and remembers it. */
async function inventVoice(page: Page): Promise<string[]> {
  const said: string[] = [];
  await page.exposeFunction('hearVoice', (text: string) => void said.push(text));
  await page.addInitScript(
    `Object.defineProperty(window, 'speechSynthesis', {
       value: { speak: (one) => { window.hearVoice(one.text); one.onend?.(); } },
     });`,
  );
  return said;
}

test('a plain browser makes a sound for an alert, and says nothing until asked to', async ({
  page,
}) => {
  const said = await inventVoice(page);
  const notes = await inventSound(page);
  const worker = await open(page, mealWithAlert(0));
  await expect.poll(notes).toBe(3);
  await expect(voiceSwitch(page)).toHaveAttribute('aria-checked', 'false');
  expect([said, worker.asked]).toEqual([[], []]);

  await voiceSwitch(page).click();
  await page.reload();
  await expect(voiceSwitch(page)).toHaveAttribute('aria-checked', 'true');
});

test('a plain browser asked to read out says an alert once and reports it', async ({ page }) => {
  const said = await inventVoice(page);
  await page.addInitScript("localStorage.setItem('alerts-aloud', 'true')");
  const worker = await open(page, mealWithAlert(0));
  await expect
    .poll(() => worker.asked)
    .toEqual([{ action: 'spoken', body: { alertId: 'a-1', device: 'browser' } }]);
  expect(said).toEqual([PARSNIPS]);
});

test('in the app the page leaves speaking to the app', async ({ page }) => {
  const said = await inventVoice(page);
  const asked = await inventFrame(page);
  const worker = await open(page, mealWithAlert(0));
  await expect.poll(() => asked('notify.schedule').length).toBeGreaterThan(0);
  expect([asked('speak'), said, worker.asked]).toEqual([[], [], []]);
});

const APP = {
  ...{ bridge: 1, app: '1', device: 'phone' },
  ...{ notifications: 'allowed', reminders: 'allowed' },
};

test('in the app the voice is turned off and on by asking the app', async ({ page }) => {
  const asked = await inventFrame(page, { info: { ...APP, aloud: true }, 'alerts.aloud': {} });
  await open(page);
  await expect(voiceSwitch(page)).toHaveAttribute('aria-checked', 'true');
  await voiceSwitch(page).click();
  await expect(voiceSwitch(page)).toHaveAttribute('aria-checked', 'false');
  expect(asked('alerts.aloud')).toEqual([{ on: false }]);
});

test('an app too old to be quiet says that it needs an update', async ({ page }) => {
  await inventFrame(page, { info: APP });
  await open(page);
  await expect(page.getByText('Update it in TestFlight to choose')).toBeVisible();
  await expect(voiceSwitch(page)).toHaveCount(0);
});

test('an app that may notify gives the Worker its address', async ({ page }) => {
  const address = { deviceToken: 'example-device', environment: 'sandbox' };
  await inventFrame(page, {
    info: APP,
    'notify.register': address,
  });
  const worker = await open(page);
  await expect.poll(() => worker.asked).toContainEqual({ action: 'push/register', body: address });
});

test('in the app, a step marked done with no signal is not announced by the phone later', async ({
  page,
}) => {
  const asked = await inventFrame(page);
  const worker = await open(page);
  const given = () => JSON.stringify(asked('notify.schedule').at(-1) ?? null);
  await expect.poll(given).toContain(PARSNIPS);

  worker.online = false;
  await worker.drop();
  await openStep(page, PARSNIPS);
  await page.getByRole('button', { name: 'Mark as done' }).click();
  await expect.poll(given).not.toContain(PARSNIPS);
  expect(given()).toContain('alerts');
});

test('a mark carries the time of the tap, not of the last message', async ({ page }) => {
  await page.clock.install();
  const worker = await open(page);
  worker.online = false;
  await worker.drop();
  await page.clock.runFor(3 * MINUTE);
  await openStep(page, PARSNIPS);
  await page.getByRole('button', { name: 'Mark as done' }).click();
  const sent = page.waitForRequest((request) => request.url().includes('/steps/'));
  worker.online = true;
  await page.clock.runFor(MINUTE);
  const { at } = (await sent).postDataJSON() as { at: string };
  const waited = Date.parse(at) - Date.parse(inventMeal().now);
  // The page looks at the clock once a second.
  expect(waited).toBeGreaterThan(3 * MINUTE - 1_000);
  expect(waited).toBeLessThan(4 * MINUTE);
});

test('a mark the Worker refuses is said to be refused', async ({ page }) => {
  await open(page);
  const error = { code: 'not-found', message: 'No such step' };
  await page.route('**/steps/**', (route) => route.fulfill({ status: 404, json: { v: 1, error } }));
  await openStep(page, PARSNIPS);
  await page.getByRole('button', { name: 'Mark as done' }).click();
  await expect(page.getByText('That step has changed since. It was not marked.')).toBeVisible();
});

test('the recipes of the cook are kept for reading with no signal', async ({ page }) => {
  await page.route('**/recipes/example-*', (route) => route.fulfill({ body: 'A recipe' }));
  await open(page);
  const kept = () =>
    page.evaluate(`(async () => {
      const found = await Promise.all((await caches.keys()).map(async (name) =>
        (await (await caches.open(name)).keys()).map(({ url }) => new URL(url).pathname)));
      return found.flat().sort();
    })()`);
  const recipes = [...new Set(inventMeal().steps.flatMap(({ recipeId }) => recipeId ?? []))];
  await expect.poll(kept).toEqual(recipes.map((id) => `/recipes/${id}`).sort());
});

test('a device that is signed out keeps nothing of the cook', async ({ page }) => {
  const worker = await open(page);
  worker.online = false;
  await worker.drop();
  await openStep(page, PARSNIPS);
  await page.getByRole('button', { name: 'Mark as done' }).click();
  const kept = () =>
    page.evaluate("['live-cook', 'waiting-marks'].filter((name) => localStorage.getItem(name))");
  await expect.poll(kept).toEqual(['live-cook', 'waiting-marks']);

  const error = { code: 'unauthorised', message: 'Signed out' };
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({ status: 401, json: { v: 1, error } }),
  );
  await expect.poll(kept, { timeout: 20_000 }).toEqual([]);
});
