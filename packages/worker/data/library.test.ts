import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { categories } from '../../../tests/fixtures/index.ts';
import config from '../config/data-repository.json';
import { freshStore } from '../test/app.ts';
import { startClock } from '../test/clock.ts';
import { fakeGitHub, type FakeGitHub } from '../test/github.ts';
import { blobName } from './copy.ts';
import { library } from './library.ts';

let github: FakeGitHub;
beforeEach(async () => {
  startClock();
  github = await fakeGitHub();
  await freshStore();
});
afterEach(() => vi.useRealTimers());

const passCheckTime = () => vi.setSystemTime(Date.now() + (config.checkEverySeconds + 1) * 1000);

test('it holds every recipe, menu and the food-safety table, with a commit for each recipe', async () => {
  const { recipes, menus, foodSafety, commits } = await library(env);
  expect(Object.keys(recipes)).toContain('example-roast');
  expect(menus['example-lunch']?.courses).toHaveLength(2);
  expect(foodSafety?.foods['example-bird']?.minimum).toBe(70);
  expect(commits['example-soup']).toBe(github.head);
});

test('the lists recipes are filed under are the ones kept, or else what is in use', async () => {
  expect((await library(env)).categories).toEqual(categories);
  for (const broken of [null, '{ "v": 1 }', 'not JSON']) {
    await github.commitElsewhere({ 'config/categories.json': broken });
    passCheckTime();
    const { typeOfMeal } = (await library(env)).categories;
    expect(typeOfMeal).toEqual(['Lunch']);
  }
});

test('reading again soon asks GitHub nothing', async () => {
  await library(env);
  const before = github.asked.length;
  await library(env);
  expect(github.asked).toHaveLength(before);
});

test('a change made elsewhere is picked up, reading only what changed', async () => {
  const old = (await library(env)).commits['example-soup'];
  const soup = github.text('recipes/example-soup.json').replace('Example soup', 'Better soup');
  await github.commitElsewhere({
    'recipes/example-soup.json': soup,
    'menus/example-lunch.json': null,
  });
  passCheckTime();
  github.asked.length = 0;
  const { recipes, menus, commits } = await library(env);
  expect(recipes['example-soup']?.name).toBe('Better soup');
  expect(menus).toEqual({});
  expect(commits['example-soup']).toBe(github.head);
  expect(commits['example-roast']).toBe(old);
  expect(github.asked.filter((what) => what.startsWith('GET blobs/'))).toHaveLength(1);
});

test('when GitHub is down, the copy is still there', async () => {
  await library(env);
  github.isDown = true;
  passCheckTime();
  expect(Object.keys((await library(env)).recipes)).toContain('example-roast');
});

test('with no copy and no GitHub, it says so', async () => {
  github.isDown = true;
  await expect(library(env)).rejects.toMatchObject({ code: 'unavailable' });
});

test('with no repository set up, it says so without asking anybody', async () => {
  const bare = { ...env, DATA_REPOSITORY: '' };
  await expect(library(bare)).rejects.toMatchObject({ code: 'unavailable' });
  expect(github.asked).toEqual([]);
});

test('a first read too big for one request is finished by the next', async () => {
  const many = Object.fromEntries(
    Array.from({ length: config.maxFilesPerRead + 1 }, (_, n) => [
      `recipes/r-${n}.json`,
      JSON.stringify({ id: `r-${n}` }),
    ]),
  );
  github = await fakeGitHub(many);
  await expect(library(env)).rejects.toMatchObject({ code: 'unavailable' });
  expect(Object.keys((await library(env)).recipes)).toHaveLength(config.maxFilesPerRead + 1);
});

test('files that are not JSON, or are not ours to read, are left out', async () => {
  await github.commitElsewhere({
    'recipes/broken.json': '{',
    'recipes/notes.txt': 'x',
    'other/a.json': '{}',
  });
  expect(Object.keys((await library(env)).recipes)).not.toContain('broken');
});

test('names content as Git does', async () => {
  // From `echo hello | git hash-object --stdin`.
  const name = await blobName(new TextEncoder().encode('hello\n'));
  expect(name).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
});
