/** What is in the cupboard is seen in one place, and kept up to date there. */
import { expect, test, type Page } from '@playwright/test';
import { cupboard } from '../fixtures/index.ts';
import { inventCupboard } from './invented-cupboard.ts';
import { expectSoundScreen } from './screen.ts';

test.skip(({ viewport }) => viewport?.height === 640, 'The kitchen wall shows only the cook.');

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });
const group = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

async function open(page: Page, list: typeof cupboard | null = cupboard) {
  const invented = await inventCupboard(page, list);
  await page.goto('/cupboard/');
  return invented;
}

test('everything is in its group, and can be searched and narrowed', async ({ page }) => {
  await open(page);
  await expect(page.getByText('3 things · all of it looked through on 2 Jan')).toBeVisible();
  await expect(group(page, 'Spices')).toContainText('Not sure. What it is.');
  await expect(button(page, /^Bouillon/)).toContainText('Date on the lid: Nov 2030, now past');
  await expectSoundScreen(page);
  await page.getByLabel('Search the cupboard').fill('stock');
  await expect(button(page, /^Bouillon/)).toBeVisible();
  await expect(button(page, /^Honey/)).toHaveCount(0);
  await page.getByLabel('Search the cupboard').fill('');
  await button(page, 'Not sure · 1').click();
  await expect(button(page, /^Salt/)).toBeVisible();
  await expect(button(page, /^Bouillon/)).toHaveCount(0);
});

test('a long list is folded into its groups', async ({ page }) => {
  const items = Array.from({ length: 30 }, (_, n) => ({
    ...{ name: `Example ${n}`, kind: n % 2 ? 'Herbs' : 'Spices' },
  }));
  await open(page, { ...cupboard, items });
  await expect(button(page, 'Example 1')).toBeHidden();
  await group(page, 'Herbs').getByText('Herbs').click();
  await expect(button(page, /^Example 1$/)).toBeVisible();
  // Nothing done to one of them folds the rest away.
  await button(page, /^Example 1$/).click();
  await button(page, 'Ran out').click();
  await expect(page.getByText('Ran out: Example 1.')).toBeInViewport();
  await expect(button(page, /^Example 3$/)).toBeVisible();
});

test('what ran out waits to be bought again, and each step can be undone', async ({ page }) => {
  const { changes } = await open(page);
  await button(page, /^Bouillon/).click();
  await expectSoundScreen(page);
  await button(page, 'Ran out').click();
  await expect(page.getByText('Ran out: Bouillon.')).toBeVisible();
  await expect(group(page, 'Ran out')).toContainText('Bouillon');
  await expect(group(page, 'Tins, jars and stock')).toHaveCount(0);
  await expectSoundScreen(page);
  await button(page, 'Undo that').click();
  await expect(group(page, 'Tins, jars and stock')).toContainText('Bouillon');

  await button(page, 'Ran out').click();
  await button(page, 'Bought again').click();
  await expect(page.getByText('Bouillon is back in the cupboard.')).toBeVisible();
  await expect(group(page, 'Ran out')).toHaveCount(0);
  await expect(button(page, /^Bouillon/)).toContainText('× 1');
  await expect(button(page, /^Bouillon/)).not.toContainText('Date on the lid');
  await button(page, 'Undo that').click();
  await expect(group(page, 'Ran out')).toContainText('Bouillon');
  expect([...changes.values()]).toMatchObject([{ item: { count: 2, dateOnLid: '2030-11' } }]);
});

test('the number of something goes up and down', async ({ page }) => {
  await open(page);
  await button(page, /^Bouillon/).click();
  await button(page, 'Used one').click();
  await expect(button(page, /^Bouillon/)).toContainText('× 1');
  await expect(button(page, 'Used one')).toHaveCount(0);
  await button(page, 'Got another').click();
  await expect(button(page, /^Bouillon/)).toContainText('× 2');
  await button(page, 'Undo that').click();
  await expect(button(page, /^Bouillon/)).toContainText('× 1');
});

test('things bought are added one after another', async ({ page }) => {
  const { changes } = await open(page);
  await button(page, 'Add something').click();
  await button(page, 'Add it').click();
  await expect(page.getByText('Say what it is.')).toBeVisible();
  await page.getByLabel('What it is').fill('Mace');
  await page.getByLabel('Listed under').selectOption('Spices');
  await page.getByText('More about it').click();
  await page.getByLabel(/^Date on the lid/).fill('31/11/2032');
  await button(page, 'Add it').click();
  await expect(page.getByText('Write the date as')).toBeVisible();
  await page.getByLabel(/^Date on the lid/).fill('11/32');
  await expectSoundScreen(page);
  await button(page, 'Add it').click();
  await expect(page.getByText('Mace added.')).toBeVisible();
  await expect(group(page, 'Spices')).toContainText('Mace');
  await expect(page.getByLabel('What it is')).toHaveValue('');
  expect([...changes.values()]).toMatchObject([
    { item: { name: 'Mace', kind: 'Spices', dateOnLid: '2032-11', seenOn: '2031-01-05' } },
  ]);
  await button(page, 'Undo that').click();
  await expect(button(page, /^Mace/)).toHaveCount(0);
  await expect(group(page, 'Ran out')).toHaveCount(0);
});

test('what nobody was sure of is settled, and a mistake is taken off', async ({ page }) => {
  await open(page);
  await button(page, /^Salt/).click();
  await button(page, 'It is right as it is').click();
  await expect(page.getByText('Not sure. What it is.')).toHaveCount(0);
  await button(page, 'Undo that').click();
  await button(page, 'Change').click();
  await page.getByLabel('What it is').fill('Example salt');
  await expectSoundScreen(page);
  await button(page, 'Save').click();
  await expect(page.getByText('Example salt changed.')).toBeVisible();
  await expect(page.getByText('Not sure. What it is.')).toHaveCount(0);
  await button(page, 'Change').click();
  await button(page, 'Take it off the list').click();
  await expect(button(page, /^Example salt/)).toHaveCount(0);
  await expect(group(page, 'Ran out')).toHaveCount(0);

  await page.getByText('Labels nobody could read').click();
  await button(page, 'Take off: A jar with no label.').click();
  await expect(group(page, 'Labels nobody could read')).toHaveCount(0);
});

test('when somebody else changed it first, theirs is shown', async ({ page }) => {
  const invented = await open(page);
  await button(page, /^Bouillon/).click();
  await button(page, 'Used one').click();
  await expect(button(page, 'Undo that')).toBeVisible();
  invented.conflict = true;
  invented.list = { ...cupboard, items: [{ name: 'Example paste', kind: 'Spices' }] };
  invented.changes.clear();
  await button(page, 'Got another').click();
  await expect(page.getByText(/Someone else changed this first/)).toBeVisible();
  await expect(button(page, /^Example paste/)).toBeVisible();
  await expect(button(page, 'Undo that')).toHaveCount(0);
});

test('with nothing listed yet, the first thing can be added', async ({ page }) => {
  await open(page, null);
  await expect(page.getByText('Nothing is listed yet.')).toBeVisible();
  await expectSoundScreen(page);
  await button(page, 'Add something').click();
  await page.getByLabel('What it is').fill('Mace');
  await button(page, 'Add it').click();
  await expect(group(page, 'Other')).toContainText('Mace');
});

test('something sent again after its answer was lost is listed once, as it is typed now', async ({
  page,
}) => {
  const invented = await open(page);
  await button(page, 'Add something').click();
  for (const typed of ['', '3']) {
    invented.loseAnswer = true;
    await page.getByLabel('What it is').fill('Mace');
    await button(page, 'Add it').click();
    await expect(page.getByText(/Can’t reach the app/)).toBeVisible();
    await page.getByLabel(/^How many/).fill(typed);
    await button(page, 'Add it').click();
    await expect(page.getByLabel('What it is')).toHaveValue('');
  }
  const counts = [...invented.changes.values()].map(({ item }) => item?.count);
  expect(counts).toEqual([undefined, 3]);
});
