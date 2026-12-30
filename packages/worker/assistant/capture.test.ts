import { env } from 'cloudflare:workers';
import {
  MAX_RECIPE_PHOTOS,
  type Categories,
  type Draft,
  type JpegImage,
  type Recipe,
} from '@cooking-assistant/core';
import { beforeEach, expect, test, vi } from 'vitest';
import { categories, recipes } from '../../../tests/fixtures/index.ts';
import { call, freshStore, migrate, signIn } from '../test/app.ts';
import { fakeGitHub, type FakeGitHub } from '../test/github.ts';
import { jpeg, segment } from '../test/jpeg.ts';
import { scriptedModel, toldTo, type ScriptedModel } from '../test/model.ts';
import { household } from '../test/private.ts';
import { getDraft } from '../store/drafts.ts';
import { runJob } from './run.ts';

const LINK = 'https://recipes.example.test/soup';
const PAGE = '<title>Leek soup</title><p>Slice three leeks.</p>';

let github: FakeGitHub;
let token: string;
beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  github = await fakeGitHub();
  github.elsewhere = () => new Response(PAGE, { headers: { 'Content-Type': 'text/html' } });
  await freshStore();
  ({ token } = await signIn());
});

const { 'example-soup': written = {} as Recipe, 'example-roast': roast = {} as Recipe } = recipes;
const soup: Recipe = { ...written, id: 'new-soup', name: 'New soup' };

/** The soup, with its simmering ended by a probe instead of a timer. */
const probed = (probe: object) => ({
  ...soup,
  steps: soup.steps.map((step) =>
    step.id === 'simmer'
      ? { ...step, kind: 'probe', probes: [{ place: 'middle', ...probe }] }
      : step,
  ),
});

const answerWith = (recipe: object, parts: object[] = [], flags: object[] = []) => ({
  recipe,
  parts,
  flags,
});

interface Sent {
  text?: string;
  link?: string;
  notes?: string;
  image?: JpegImage;
  images?: JpegImage[];
}
const capture = (model: ScriptedModel, { text = '', link, notes, ...photos }: Sent) =>
  runJob(env, model, { job: 'capture', text, context: { link, notes }, ...photos }, 'sam');

async function captured(answer: object, sent: Sent = { text: 'Leek soup.' }): Promise<Draft> {
  const { draft } = await capture(scriptedModel(answer), sent);
  return (await call('GET', `/drafts/${draft?.id}`, { token })).json();
}

test('a description becomes a draft, and nothing is saved', async () => {
  const flags = [{ path: 'serves', text: 'It did not say.' }];
  const draft = await captured(answerWith(soup, [], flags));
  expect(draft).toMatchObject({ summary: 'New soup', flags, source: { text: 'Leek soup.' } });
  expect(draft).not.toHaveProperty('example');
  expect(github.files()).not.toHaveProperty(['recipes/new-soup.json']);
});

test('a link is read, and the recipe says where it is from whatever the model says', async () => {
  const model = scriptedModel(answerWith({ ...soup, source: { title: 'Mine', url: 'x' } }));
  const { draft } = await capture(model, { link: LINK });
  expect(JSON.stringify(toldTo(model).facts['recipeFormat'])).toContain('activeMinutes');
  expect(toldTo(model).facts['page']).toEqual({
    title: 'Leek soup',
    content: 'Slice three leeks.',
  });
  const kept = await (await call('GET', `/drafts/${draft?.id}`, { token })).json<Draft>();
  expect(kept.recipe.source).toMatchObject({ title: 'Leek soup', url: LINK });
  expect(kept.source).toEqual({ link: LINK });
});

test('a person’s notes go to the model whichever way the recipe comes, and stay with the draft', async () => {
  const notes = 'We halve the sugar.';
  const flags = [{ path: 'ingredients/leeks', text: 'Your note: the page said 3.' }];
  const ways: Sent[] = [{ link: LINK }, { text: 'Leek soup.' }, { images: [page('one')] }];
  for (const way of ways) {
    const model = scriptedModel(answerWith(soup, [], flags));
    const { draft } = await capture(model, { ...way, notes });
    expect(toldTo(model).facts['notes']).toBe(notes);
    const kept = await (await call('GET', `/drafts/${draft?.id}`, { token })).json<Draft>();
    expect(kept.source?.notes).toBe(notes);
    expect(kept.flags).toEqual(flags);
  }
  // With none, the model is told nothing about notes and the draft holds none.
  const model = scriptedModel(answerWith(soup));
  const { draft } = await capture(model, { text: 'Leek soup.' });
  expect(toldTo(model).facts).not.toHaveProperty('notes');
  const kept = await (await call('GET', `/drafts/${draft?.id}`, { token })).json<Draft>();
  expect(kept.source).toEqual({ text: 'Leek soup.' });
});

test('notes alone are not a recipe, and over-long ones are refused', async () => {
  const model = scriptedModel(answerWith(soup));
  await expect(capture(model, { notes: 'Less salt.' })).rejects.toMatchObject({ code: 'invalid' });
  const body = { job: 'capture', text: 'Soup.', context: { notes: 'x'.repeat(4001) } };
  expect((await call('POST', '/assistant', { token, body })).status).toBe(422);
});

test('a name from People that a note brought into the recipe is pointed out', async () => {
  const body = { revision: 0, household };
  expect((await call('PUT', '/private/people', { token, body })).ok).toBe(true);
  const named = { ...soup, summary: 'Robin likes it with less salt.' };
  const sent = { text: 'Leek soup.', notes: 'Robin likes less salt.' };
  const { flags } = await captured(answerWith(named), sent);
  expect(flags).toContainEqual({
    path: 'name',
    text: expect.stringContaining('name that is in People') as string,
  });
  // Without notes nothing private is looked up, so a recipe from a page is left as it was read.
  expect((await captured(answerWith({ ...named, id: 'other-soup' }))).flags).toEqual([]);
});

test('the model may only suggest filing a recipe where the lists already have a name', async () => {
  const model = scriptedModel(
    answerWith({ ...soup, typeOfMeal: ['dinner', 'Elevenses'], timeOfYear: ['Harvest'] }),
  );
  const { draft } = await capture(model, { text: 'Leek soup.' });
  expect(toldTo(model).facts['filing']).toEqual({
    typeOfMeal: categories.typeOfMeal,
    timeOfYear: categories.timeOfYear.map(({ name }) => name),
  });
  const { recipe } = await (await call('GET', `/drafts/${draft?.id}`, { token })).json<Draft>();
  expect(recipe.typeOfMeal).toEqual(['Dinner']);
  expect(recipe).not.toHaveProperty('timeOfYear');
});

test('a suggestion on a part keeps to the lists too', async () => {
  const part = { ...soup, id: 'new-part', typeOfMeal: ['Elevenses', 'Lunch'] };
  const { parts } = await captured(
    answerWith({ ...soup, parts: [{ recipe: 'new-part' }] }, [part]),
  );
  expect(parts[0]?.typeOfMeal).toEqual(['Lunch']);
});

test('a dish and its part can each bring a new name', async () => {
  const model = scriptedModel(
    answerWith({ ...soup, parts: [{ recipe: 'new-part' }] }, [{ ...soup, id: 'new-part' }]),
  );
  const { draft } = await capture(model, { text: 'Leek soup.' });
  const path = `/drafts/${draft?.id}`;
  const { recipe, parts } = await (await call('GET', path, { token })).json<Draft>();
  const body = {
    recipe: { ...recipe, typeOfMeal: ['Picnic'] },
    parts: parts.map((one) => ({ ...one, typeOfMeal: ['Batch cooking'] })),
  };
  expect((await call('POST', `${path}/confirm`, { token, body })).status).toBe(201);
  expect(github.json<Categories>('config/categories.json').typeOfMeal).toEqual([
    ...categories.typeOfMeal,
    'Picnic',
    'Batch cooking',
  ]);
});

/** A photo that says where it was taken, told apart from others by its colour profile. */
const page = (name: string, taken: number[][] = []): JpegImage => ({
  type: 'image/jpeg',
  data: jpeg([...taken, segment(0xe2, `ICC_PROFILE\0${name}`)]).toBase64(),
});
const PLACE = [segment(0xe1, 'Exif: a place')];
const PAGES = ['one', 'two', 'three'];

test.each([
  ['one photo', { image: page('one', PLACE) }, ['one']],
  ['several photos', { images: PAGES.map((name) => page(name, PLACE)) }, PAGES],
])('%s reach the model in order, without where they were taken', async (_, sent, names) => {
  const model = scriptedModel(answerWith(soup));
  const { draft } = await capture(model, sent);
  const clean = names.map((name) => page(name));
  expect(model.asked[0]?.images).toEqual(clean);
  const kept = await (await call('GET', `/drafts/${draft?.id}`, { token })).json<Draft>();
  expect(kept.source).toEqual({ image: clean[0], images: clean });
});

test('photos go when their draft does, and no other draft loses any', async () => {
  const first = await captured(answerWith(soup), { images: PAGES.map((name) => page(name)) });
  const second = await captured(answerWith(soup), { images: [page('other')] });
  await call('POST', `/drafts/${first.id}/reject`, { token });
  const { results } = await env.DB.prepare('SELECT draft FROM draft_photos').all();
  expect(results).toEqual([{ draft: second.id }]);
});

test('a draft from before photos had a table of their own keeps its photo', async () => {
  const name = '0008_draft_photos.sql';
  await freshStore({ before: name });
  const content = JSON.stringify({ recipe: soup, parts: [], flags: [] });
  const old = env.DB.prepare(
    `INSERT INTO drafts (id, created_at, example, content, text, image_type, image)
     VALUES (?, 1, 0, ?, 'Leek soup.', ?, ?)`,
  );
  const image = page('old');
  await env.DB.batch([
    old.bind('with', content, image.type, image.data),
    old.bind('without', content, null, null),
  ]);
  await migrate({ from: name });
  const kept = { text: 'Leek soup.' };
  expect((await getDraft(env, 'with'))?.source).toEqual({ ...kept, image, images: [image] });
  expect((await getDraft(env, 'without'))?.source).toEqual(kept);
});

/** A sound JPEG of this many large pieces. The most that is accepted has 16. */
const photoOf = (pieces: number): JpegImage => ({
  type: 'image/jpeg',
  data: jpeg(Array.from({ length: pieces }, () => segment(0xdb, 'x'.repeat(62_000)))).toBase64(),
});

test('six photos of the largest size are read as one recipe', async () => {
  const body = (images: JpegImage[]) => ({ job: 'capture', images });
  const photo = photoOf(16);
  const most = Array.from({ length: MAX_RECIPE_PHOTOS }, () => photo);
  const asked = await call('POST', '/assistant', { token, body: body(most) });
  expect(asked.status).toBe(200);
  const { draft } = await asked.json<{ draft: { id: string } }>();
  const kept = await (await call('GET', `/drafts/${draft.id}`, { token })).json<Draft>();
  expect(kept.source?.images).toEqual(most);
});

test.each([
  ['more photos than the most', { images: Array(MAX_RECIPE_PHOTOS + 1).fill(page('one')) }],
  ['a photo over the size limit', { image: photoOf(17) }],
  ['no photo in the list', { images: [] }],
  ['one photo and several', { image: page('one'), images: [page('two')] }],
  ['one that is not a photo', { images: [page('one'), { type: 'image/jpeg', data: btoa('no') }] }],
])('%s is refused', async (_, photos) => {
  const body = { job: 'capture', ...photos };
  expect((await call('POST', '/assistant', { token, body })).status).toBe(422);
});

test('nothing at all is refused before the model is asked', async () => {
  const model = scriptedModel();
  await expect(capture(model, {})).rejects.toMatchObject({ code: 'invalid' });
  expect(model.asked).toHaveLength(0);
});

test('a temperature the model wrote down itself is always flagged', async () => {
  const { flags } = await captured(answerWith(probed({ target: 80, safeMinimum: 75 })));
  expect(flags.map(({ path }) => path)).toEqual(['steps/simmer/probes/0']);
});

test('a food in the safety table needs no flag', async () => {
  const { flags } = await captured(answerWith(probed({ target: 80, food: 'example-bird' })));
  expect(flags).toEqual([]);
});

test('a food that is safe once seared is always flagged, for a person to say it is whole', async () => {
  const food = 'example-whole-joint';
  const cooked = probed({ target: 45, food });
  const sear = { id: 'sear', text: 'Sear it.', kind: 'action', sears: [food] };
  const { flags } = await captured(answerWith({ ...cooked, steps: [sear, ...cooked.steps] }));
  expect(flags).toEqual([
    { path: 'steps/simmer/probes/0', text: expect.stringContaining('not rolled') as string },
  ]);
});

test.each([
  ['a food to sear that nothing sears', probed({ target: 45, food: 'example-whole-joint' })],
  ['a target below the food’s minimum', probed({ target: 60, food: 'example-bird' })],
  ['a target with nothing to say it is safe', probed({ target: 60 })],
  ['the id of a recipe there is already', written],
  ['a part that does not exist', { ...soup, parts: [{ recipe: 'gone' }] }],
])('%s is refused, and the model told why', async (_, recipe) => {
  const model = scriptedModel(answerWith(recipe), answerWith(recipe));
  await expect(capture(model, { text: 'Soup.' })).rejects.toMatchObject({ code: 'unavailable' });
  expect(toldTo(model, 1).lastAnswerWasRefusedBecause?.[0]?.path).toMatch(/^recipe/);
});

test('a new part is kept with the recipe that uses it, and both are saved together', async () => {
  const butter = { ...recipes['example-butter'], id: 'new-butter' } as Recipe;
  const dish = {
    ...roast,
    id: 'new-roast',
    parts: [{ recipe: 'new-butter' }],
    steps: roast.steps.map((step) =>
      step.id === 'prep' ? { ...step, after: ['new-butter/mix'] } : step,
    ),
  };
  const { id, recipe, parts } = await captured(answerWith(dish, [butter]));
  const body = { recipe, parts };
  expect((await call('POST', `/drafts/${id}/confirm`, { token, body })).status).toBe(201);
  expect(Object.keys(github.files())).toEqual(
    expect.arrayContaining(['recipes/new-roast.json', 'recipes/new-butter.json']),
  );
});

const confirm = (id: string, recipe: object, parts: object[] = []) =>
  call('POST', `/drafts/${id}/confirm`, { token, body: { recipe, parts } });

test('what is confirmed is what the person corrected it to, and the draft is gone', async () => {
  const { id, recipe } = await captured(answerWith(soup));
  const confirmed = await confirm(id, { ...recipe, name: 'Corrected' });
  expect(await confirmed.json()).toMatchObject({ id: 'new-soup', commit: github.head });
  expect(github.json<Recipe>('recipes/new-soup.json').name).toBe('Corrected');
  expect((await call('GET', `/drafts/${id}`, { token })).status).toBe(404);
});

test('a correction that is not safe is refused, and the draft stays', async () => {
  const { id } = await captured(answerWith(soup));
  const response = await confirm(id, probed({ target: 60, food: 'example-bird' }));
  expect(response.status).toBe(422);
  expect(await response.text()).toContain('example-bird');
  expect(github.files()).not.toHaveProperty(['recipes/new-soup.json']);
  expect((await call('GET', `/drafts/${id}`, { token })).status).toBe(200);
});

test('a rejected draft is gone, with what it was read from', async () => {
  const { id } = await captured(answerWith(soup));
  expect((await call('POST', `/drafts/${id}/reject`, { token })).status).toBe(204);
  const { results } = await env.DB.prepare('SELECT * FROM drafts').all();
  expect(results).toEqual([]);
  expect((await call('POST', `/drafts/${id}/reject`, { token })).status).toBe(404);
});

test('a made-up draft cannot be saved', async () => {
  const body = { job: 'capture', text: 'Leek soup.' };
  const asked = await call('POST', '/assistant', { token, body });
  const { draft, example } = await asked.json<{ draft: { id: string }; example: boolean }>();
  expect(example).toBe(true);
  const response = await confirm(draft.id, soup);
  expect(response.status).toBe(409);
  expect(await response.text()).toContain('This is an example');
  expect(github.files()).not.toHaveProperty(['recipes/new-soup.json']);
});
