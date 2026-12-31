import { expect, test, type Page } from '@playwright/test';
import { inventWorker, signIn } from './invented-cook.ts';
import { inventCurves, inventLargeMeal, inventMeal } from './invented-meal.ts';
import { isPhone, openStep } from './open-step.ts';
import { expectSoundScreen } from './screen.ts';

const PARSNIPS = 'Put the example parsnips in the oven';
const COOK_TARGET = 64;
/** Longer than this between a tap and its effect feels slow. Generous, for a busy test machine. */
const QUICK_MS = 500;
/** Runs in the page: the time from a tap to the second frame drawn after it. */
const TAP_AND_WAIT = `(async () => {
  const button = [...document.querySelectorAll('button')].find((one) =>
    (one.getAttribute('aria-label') ?? one.textContent).includes('Large example step 20'));
  const nextFrame = () => new Promise((done) => requestAnimationFrame(done));
  const before = performance.now();
  button.click();
  await nextFrame();
  await nextFrame();
  return performance.now() - before;
})()`;

test.use({ timezoneId: 'Europe/London' });

async function open(page: Page) {
  const worker = await inventWorker(page);
  worker.cook = inventMeal();
  worker.curves = inventCurves();
  await page.goto('/cook/');
  await signIn(page);
  await expect(page.getByText(PARSNIPS).first()).toBeVisible();
  return worker;
}
const isIpad = () => test.info().project.name.endsWith('ipad');
const finishedSwitch = (page: Page) =>
  page.getByRole('switch', { name: 'Keep finished steps in the list' });
const plot = (page: Page) => page.getByRole('img', { name: /Core temperatures/ });

test('everything going on is on one screen', async ({ page }) => {
  await open(page);
  await expect(plot(page)).toHaveAccessibleName(/probe 4: 42\.1°C at 14:3\d, target 48°C/);
  await expect(page.getByText('About 14:49 to reach 48°C')).toBeVisible();
  await expect(page.getByText('Not what the step needs')).toBeVisible();
  await expect(page.getByText('The step needs 200°C fan')).toBeVisible();
  const list = page.getByRole('list', { name: isPhone() ? 'Timers' : 'Steps' });
  await expect(list).toContainText(PARSNIPS);
  await expect(list).toContainText('~14:49');
  // On an iPad on its side the columns scroll, not the page, so the step's button stays in reach.
  if (isIpad()) await expect(page.getByRole('button', { name: 'Mark as done' })).toBeInViewport();
  await expectSoundScreen(page);
});

test('a step says how much of each thing goes in', async ({ page }) => {
  await open(page);
  if (!isPhone()) await openStep(page, 'Start the example stuffing');
  await expect(page.getByText('175g example breadcrumbs')).toBeVisible();
  await expect(page.getByText('1½ onions, finely chopped')).toBeVisible();
  await expectSoundScreen(page);
});

test('a step opens its method and can be marked done, and undone', async ({ page }) => {
  const worker = await open(page);
  await openStep(page, isPhone() ? 'Take the rare joint out of the small oven' : 'until rare');
  await expect(page.getByText('Cover it loosely with foil.')).toBeVisible();
  const done = page.getByRole('button', { name: 'Mark as done' });
  expect((await done.boundingBox())?.height).toBeGreaterThanOrEqual(COOK_TARGET);
  await done.click();
  await expect.poll(() => worker.marks.map(({ mark }) => mark)).toEqual(['done']);
  if (isPhone()) await page.getByRole('button', { name: /^Undo: Roast/ }).click();
  else {
    await openStep(page, 'until rare');
    await page.getByRole('button', { name: 'Not done after all' }).click();
  }
  await expect.poll(() => worker.marks.map(({ mark }) => mark)).toEqual(['done', 'undo']);
});

test('each probe says what it is in, and can be put in another part or something else', async ({
  page,
}) => {
  const worker = await open(page);
  worker.cook = inventMeal();
  worker.cook.spareProbes = [
    { number: 1, value: 19.5 },
    { number: 2, value: null },
  ];
  worker.cook.foodKinds = [
    { id: 'example-bird', label: 'Example bird', minimum: 58, hold: { minimum: 58, minutes: 2 } },
  ];
  worker.tell();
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

test('running late, more time, a new timer and the speaker all reach the Worker', async ({
  page,
}) => {
  const worker = await open(page);
  await page.getByRole('button', { name: /10 minutes later$/ }).click();
  await expect.poll(() => worker.asked).toContainEqual({ action: 'shift', body: { minutes: 10 } });
  await page.getByLabel('What to do when it ends').fill('Turn the example tray');
  await page.getByLabel('Minutes from now').fill('7');
  await page.getByRole('button', { name: 'Start the timer' }).click();
  await expect
    .poll(() => worker.asked)
    .toContainEqual({ action: 'timers', body: { text: 'Turn the example tray', minutes: 7 } });
  await page.getByRole('switch', { name: 'Kitchen speaker alerts' }).click();
  await expect.poll(() => worker.asked).toContainEqual({ action: 'speaker', body: { on: false } });
});

test('what the assistant changed is kept or undone by a person', async ({ page }) => {
  const worker = await open(page);
  await expect(page.getByText('Changed by the assistant').first()).toBeVisible();
  await page.getByRole('button', { name: 'Undo: Steam the example carrots' }).click();
  await expect.poll(() => worker.asked.map(({ action }) => action)).toContain('undo/change-1');
});

test('cooling food, a broken plan and a late meal are said first, and the meal can be moved', async ({
  page,
}) => {
  const worker = await open(page);
  const meal = inventMeal();
  const message = '49°C is below the 50°C that food kept hot must stay at';
  const holdSafety = { state: 'dropped', since: meal.now, message } as const;
  worker.cook = {
    ...meal,
    behindMinutes: 12,
    problems: [
      { kind: 'equipment-full', severity: 'clash', stepIds: [], message: 'The hob is full' },
    ],
    probes: meal.probes.map((probe) => (probe.number === 4 ? { ...probe, holdSafety } : probe)),
  };
  worker.tell();
  await expect(page.getByRole('alert')).toContainText(`Example joint 4: ${message}`);
  await expect(page.getByText('The hob is full')).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Move the meal 12 min later' }).click();
  await expect.poll(() => worker.asked).toContainEqual({ action: 'shift', body: { minutes: 12 } });
});

test('away from home, temperatures are typed in and nothing in the house is shown', async ({
  page,
}) => {
  const worker = await open(page);
  const probes = inventMeal().probes.map((probe) => ({ ...probe, forecast: null }));
  worker.cook = { ...inventMeal(), mode: 'away', ovens: [], probes };
  worker.tell();
  const reading = page.getByLabel('Example joint 4, °C');
  await reading.fill('45,5');
  worker.online = false;
  await reading.press('Enter');
  await expect(page.getByText(/may or may not have been saved/)).toBeVisible();
  await expect(reading).toHaveValue('45,5');
  worker.online = true;
  await reading.press('Enter');
  await expect(reading).toHaveValue('');
  await expect
    .poll(() => worker.asked)
    .toContainEqual({ action: 'readings', body: { probe: 4, value: 45.5 } });
  await expect(page.getByRole('switch', { name: 'Kitchen speaker alerts' })).toHaveCount(0);
  await expect(page.getByText('Ovens', { exact: true })).toHaveCount(0);
  await expectSoundScreen(page);
});

test('finishing asks first, then leads to saying how it went', async ({ page }) => {
  const worker = await open(page);
  await page.getByRole('button', { name: 'Finish the cook' }).click();
  expect(worker.asked).toEqual([]);
  await page.getByRole('button', { name: 'Finish now' }).click();
  await expect(page.getByText('This cook has finished.')).toBeVisible();
  const debrief = page.getByRole('link', { name: 'Say how it went' });
  await expect(debrief).toHaveAttribute('href', '/debrief/?id=example-cook');
});

test('a cook that is only prep has no time to eat, and ends without asking how it went', async ({
  page,
}) => {
  const worker = await open(page);
  worker.cook = { ...inventMeal(), courses: [], prepOnly: true };
  worker.tell();
  await expect(page.getByText(/(^|· )Prep$/)).toBeVisible();
  await page.getByRole('button', { name: 'Finish the cook' }).click();
  await page.getByRole('button', { name: 'Finish now' }).click();
  await expect(page.getByText('This prep has finished.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Say how it went' })).toHaveCount(0);
});

test('a change whose answer is lost says so, and what was typed is still there', async ({
  page,
}) => {
  const worker = await open(page);
  const words = page.getByLabel('What to do when it ends');
  const start = page.getByRole('button', { name: 'Start the timer' });
  await words.fill('Turn the example bread');
  await page.getByLabel('Minutes from now').fill('5');
  worker.online = false;
  await start.click();
  await expect(page.getByText(/may or may not have been saved/)).toBeVisible();
  await expect(words).toHaveValue('Turn the example bread');

  worker.online = true;
  await start.click();
  await expect(words).toHaveValue('');
  expect(worker.asked).toEqual([
    { action: 'timers', body: { text: 'Turn the example bread', minutes: 5 } },
  ]);
});

test('with no signal timers carry on, and marks are sent when it is back', async ({ page }) => {
  const worker = await open(page);
  worker.online = false;
  await worker.drop();
  await expect(page.getByRole('status').first()).toContainText('Not connected since');
  await openStep(page, PARSNIPS);
  await page.getByRole('button', { name: 'Mark as done' }).click();
  await expect(page.getByRole('status').first()).toContainText('1 mark made here will be sent');
  expect(worker.marks).toEqual([]);

  worker.online = true;
  await expect
    .poll(() => worker.marks.map(({ mark }) => mark), { timeout: 20_000 })
    .toEqual(['done']);
  await expect(page.getByText(/Not connected since/)).toHaveCount(0);
});

test('with nothing cooking, an invented meal can be started to try it', async ({ page }) => {
  const worker = await inventWorker(page);
  worker.cook = null;
  await page.goto('/cook/');
  await signIn(page);
  await expect(page.getByText('Nothing is cooking.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start it somewhere else' })).toBeVisible();
  await expectSoundScreen(page);
});

test('it stays quick with 40 steps, 4 probes and 3 hours of readings', async ({ page }) => {
  const worker = await open(page);
  const { cook, curves } = inventLargeMeal();
  worker.cook = cook;
  worker.curves = curves;
  await page.reload();
  await expect(plot(page)).toHaveAccessibleName(/probe 1.*probe 4/);
  const waited = await page.evaluate<number>(TAP_AND_WAIT);
  await expect(page.getByRole('button', { name: 'Mark as done' })).toBeVisible();
  expect(waited).toBeLessThan(QUICK_MS);
});

test('a finished step stays where it was in the list, marked done, and can be taken back', async ({
  page,
}) => {
  const worker = await open(page);
  const list = page.getByRole('list', { name: isPhone() ? 'Timers' : 'Steps' });
  const items = list.getByRole('listitem').filter({ has: page.getByRole('button') });
  await expect(finishedSwitch(page)).toHaveAttribute('aria-checked', 'true');
  await expect(items).toHaveCount(worker.cook?.steps.length ?? 0);
  await expect(items.first()).toContainText('Rest the example batter');
  await expect(items.first()).toContainText('Done');

  const step = items.filter({ hasText: PARSNIPS });
  const placeOf = async () =>
    (await items.allTextContents()).findIndex((text) => text.includes(PARSNIPS));
  const place = await placeOf();
  const tall = (await step.boundingBox())?.height ?? 0;
  await openStep(page, PARSNIPS);
  await page.getByRole('button', { name: 'Mark as done' }).click();
  await expect(step).toContainText('Done');
  expect(await placeOf()).toBe(place);
  expect((await step.boundingBox())?.height).toBeLessThan(tall);
  await expectSoundScreen(page);

  await step.getByRole('button').click();
  await page.getByRole('button', { name: 'Not done after all' }).click();
  await expect.poll(() => worker.marks.map(({ mark }) => mark)).toEqual(['done', 'undo']);
  await expect(step).not.toContainText('Done');
});

test('finished steps can be folded away instead, and this device remembers', async ({ page }) => {
  await open(page);
  await expect(page.getByText('Rest the example batter')).toBeVisible();
  await finishedSwitch(page).click();
  await expect(page.getByText('Rest the example batter')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(PARSNIPS).first()).toBeVisible();
  await expect(finishedSwitch(page)).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByText('Rest the example batter')).toHaveCount(0);
  await page.getByRole('button', { name: /^Show \d+ (finished steps|earlier)$/ }).click();
  await expect(page.getByText('Rest the example batter')).toBeVisible();
});

test('on a phone, a folded finished step can be found again, read and taken back', async ({
  page,
}) => {
  test.skip(!isPhone(), 'An iPad lists every step already.');
  const worker = await open(page);
  await finishedSwitch(page).click();
  await openStep(page, 'Take the rare joint out of the small oven');
  await page.getByRole('button', { name: 'Mark as done' }).click();
  await page.getByRole('button', { name: /^Show \d+ finished steps?$/ }).click();
  const finished = page.getByRole('list', { name: 'Finished steps' });
  await expect(finished).toContainText('Roast the example joint until rare');
  await expect(finished.getByText('Cover it loosely with foil.')).toBeVisible();
  await expectSoundScreen(page);
  await finished.getByRole('button', { name: 'Not done after all' }).click();
  await expect.poll(() => worker.marks.map(({ mark }) => mark)).toEqual(['done', 'undo']);
});

test('the cook says which meal it is and leads to every stage of it', async ({ page }) => {
  await open(page);
  const steps = page.getByRole('navigation', { name: 'Steps for this meal' });
  await expect(steps.getByRole('link', { name: 'Cook under way' })).toHaveAttribute(
    'aria-current',
    'step',
  );
  await expect(steps.getByRole('link', { name: 'Plan done' })).toHaveAttribute(
    'href',
    '/plan/?id=example-plan',
  );
});
