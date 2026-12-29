/** Hearts, feedback, photos, and the public record of a cook. */
import type {
  CookRecord,
  Debrief,
  Feedback,
  RecordPreview,
  Target,
  UnpublishedCook,
} from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import privacyRules from '../../../tools/config/privacy.json';
import { startCook } from '../test/app.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { jpeg, segment } from '../test/jpeg.ts';

const SOUP: Target = { level: 'recipe', id: 'example-soup' };
const NOTHING_EXTRA = { notes: false, feedback: false, photos: [] as string[] };

let client: CookedClient;
let at: string;
beforeEach(async () => {
  client = await cooking();
  at = `/cooks/${client.cook}`;
});
afterEach(() => vi.useRealTimers());

const heart = (by: string, on = true) => client.ask('POST', '/hearts', { by, target: SOUP, on });
const say = (text: string, target?: Target) =>
  client.ask('POST', `${at}/feedback`, { text, target, verdict: 'keep' });
const about = async ({ level, id }: Target) => {
  const query = new URLSearchParams({ level, id });
  const { feedback } = await client.get<{ feedback: Feedback[] }>(
    'GET',
    `/feedback?${query.toString()}`,
  );
  return feedback.map(({ text }) => text);
};
const taken = { type: 'image/jpeg', data: jpeg([segment(0xe1, 'Exif: a place')]).toBase64() };
const addPhoto = (change: object = {}) =>
  client.ask('POST', '/photos', { image: taken, target: SOUP, cook: client.cook, ...change });
const photo = async () => (await addPhoto()).json<{ id: string; url: string }>();
const debrief = () => client.get<Debrief>('GET', `${at}/debrief`);
type Choice = Partial<typeof NOTHING_EXTRA>;
function look(choice: Choice = {}) {
  const { notes, feedback, photos } = { ...NOTHING_EXTRA, ...choice };
  const ticks = `notes=${notes}&feedback=${feedback}&photos=${photos.join(',')}`;
  return client.ask('GET', `${at}/record-preview?${ticks}`);
}
/** Looks at the preview, then agrees to exactly that. */
async function agreed(choice: Choice = {}) {
  const { fingerprint = 'none' } = await (await look(choice)).json<Partial<RecordPreview>>();
  return { ...NOTHING_EXTRA, ...choice, fingerprint };
}
const publish = async (choice: Choice = {}) =>
  client.ask('POST', `${at}/publish`, await agreed(choice));
const recordFile = () => client.github.json<CookRecord>(`cooks/${client.cook}.json`);

test('each person has one heart for a thing, and can take it back', async () => {
  for (const by of ['sam', 'sam', 'laura']) expect((await heart(by)).status).toBe(204);
  const both = [
    { by: 'laura', target: SOUP },
    { by: 'sam', target: SOUP },
  ];
  expect(await client.get('GET', '/hearts')).toMatchObject({ hearts: both });
  await heart('sam', false);
  expect(await client.get('GET', '/hearts')).toMatchObject({ hearts: [both[0]] });
});

test('feedback on a step is found from its recipe too, and from no other', async () => {
  await say('Lovely.', SOUP);
  await say('Too long.', { level: 'step', id: 'example-soup/simmer' });
  const carrots = { level: 'recipe', id: 'example-steamed-carrots' } as const;
  await say('Cut finer.', { level: 'step', id: `example-steamed-veg/${carrots.id}/cut` });
  expect(await about(SOUP)).toEqual(expect.arrayContaining(['Lovely.', 'Too long.']));
  expect(await about(SOUP)).toHaveLength(2);
  expect(await about(carrots)).toEqual(['Cut finer.']);
});

test('feedback can be about a part made the day before, and not about something not cooked', async () => {
  expect((await say('Nice.', { level: 'recipe', id: 'example-butter' })).status).toBe(204);
  expect((await say('Nice.', { level: 'recipe', id: 'not-cooked' })).status).toBe(422);
});

test('a photo is stored without where it was taken, and can be removed', async () => {
  const { id, url } = await photo();
  const image = await client.ask('GET', `/photos/${id}`);
  expect(url).toBe(`/api/v1/photos/${id}`);
  expect(image.headers.get('Content-Type')).toBe('image/jpeg');
  expect(new Uint8Array(await image.arrayBuffer())).toEqual(jpeg());
  expect((await client.ask('DELETE', `/photos/${id}`)).status).toBe(204);
  expect((await client.ask('GET', `/photos/${id}`)).status).toBe(404);
});

test.each([
  ['something that is not a photo', { image: { ...taken, data: btoa('hello') } }, 422],
  ['a photo of something not cooked', { target: { level: 'recipe', id: 'none' } }, 422],
  ['a photo of no cook', { cook: 'none' }, 404],
])('%s is refused', async (_, change, status) => {
  expect((await addPhoto(change)).status).toBe(status);
});

test('a photo too large to store is refused before it is read', async () => {
  const data = 'A'.repeat(1_600_000);
  const response = await addPhoto({ image: { ...taken, data } });
  expect(response.status).toBe(422);
  expect(await response.text()).toContain('too much to send');
});

test('the debrief has the dishes in order, what was said, and what nobody recorded', async () => {
  await client.ask('POST', `${at}/steps/${encodeURIComponent('example-soup/chop')}`, {
    mark: 'done',
  });
  await client.ask('POST', `${at}/notes`, { text: 'Late.' });
  await photo();
  const { cook, feedback, photos, gaps } = await debrief();
  expect(cook).toMatchObject({ menu: 'example-lunch', finished: false, published: false });
  expect(cook.dishes[0]).toBe('example-soup');
  expect(cook.dishes).toHaveLength(4);
  expect(feedback).toMatchObject([{ text: 'Late.', by: 'shared', target: null }]);
  expect(photos).toMatchObject([{ target: SOUP }]);
  const unmarked = gaps.map(({ about: step }) => step);
  expect(unmarked).toContain('example-soup/simmer');
  expect(unmarked).not.toContain('example-soup/chop');
});

test('the debrief opens with GitHub down', async () => {
  client.github.isDown = true;
  expect((await debrief()).cook.name).toBe('Example lunch');
});

test('nothing is published until the cook has ended', async () => {
  expect((await publish()).status).toBe(409);
  await client.ask('POST', `${at}/finish`);
  expect((await publish()).status).toBe(201);
  expect((await debrief()).cook).toMatchObject({ finished: true, published: true });
});

test('the record says what was planned and done, and nothing private', async () => {
  const simmer = encodeURIComponent('example-soup/simmer');
  await client.ask('POST', `${at}/steps/${simmer}`, { mark: 'done' });
  await client.ask('POST', `${at}/timers`, { text: 'Ring Robin', minutes: 5 });
  await client.ask('POST', `${at}/notes`, { text: 'A private note.' });
  await say('A private word.', SOUP);
  await photo();
  await client.ask('POST', `${at}/finish`, { publish: await agreed() });
  const record = recordFile();
  const done = record.steps.find(({ id }) => id === 'example-soup/simmer');
  expect(done).toMatchObject({ status: 'done', planned: {}, actual: {} });
  expect(record).toMatchObject({ menu: 'example-lunch', headCount: 6, away: false });
  expect(Object.keys(record.pins ?? {})).toContain('example-butter');
  const text = client.github.text(`cooks/${client.cook}.json`);
  for (const secret of ['private', 'Robin', client.plan, 'paler bird', 'photos', 'Lay the table']) {
    expect(text).not.toContain(secret);
  }
  expect(Object.keys(client.github.files()).filter((path) => path.startsWith('photos/'))).toEqual(
    [],
  );
});

test('a made-up recipe somebody cooked is no longer untested once the cook is published', async () => {
  const soup = client.github.json<object>('recipes/example-soup.json');
  const veg = client.github.json<object>('recipes/example-steamed-veg.json');
  await client.github.commitElsewhere({
    'recipes/example-soup.json': JSON.stringify({ ...soup, untested: true }),
    'recipes/example-steamed-veg.json': JSON.stringify({ ...veg, untested: true }),
  });
  const simmer = encodeURIComponent('example-soup/simmer');
  await client.ask('POST', `${at}/steps/${simmer}`, { mark: 'done' });
  await client.ask('POST', `${at}/finish`, { publish: await agreed() });
  expect(client.github.json('recipes/example-soup.json')).toEqual(soup);
  // Nobody did a step of this one, so nobody can say it was cooked.
  expect(client.github.json('recipes/example-steamed-veg.json')).toHaveProperty('untested', true);
});

const isUntested = (id: string) =>
  client.github.json<{ untested?: true }>(`recipes/${id}.json`).untested === true;

async function nobodyHasCooked(...ids: string[]) {
  for (const id of ids) await client.ask('POST', `/recipes/${id}/not-cooked`);
}

test('ending a cook marks what somebody did a step of as cooked, published or not', async () => {
  await nobodyHasCooked('example-soup', 'example-steamed-veg');
  const simmer = encodeURIComponent('example-soup/simmer');
  await client.ask('POST', `${at}/steps/${simmer}`, { mark: 'done' });
  expect(isUntested('example-soup')).toBe(true);
  await client.ask('POST', `${at}/finish`);
  expect([isUntested('example-soup'), isUntested('example-steamed-veg')]).toEqual([false, true]);
  expect(Object.keys(client.github.files())).not.toContain(`cooks/${client.cook}.json`);
});

test('a skipped step is not cooking, and neither is a cook with nothing marked', async () => {
  await nobodyHasCooked('example-soup');
  const simmer = encodeURIComponent('example-soup/simmer');
  await client.ask('POST', `${at}/steps/${simmer}`, { mark: 'skipped' });
  await client.ask('POST', `${at}/finish`);
  expect(isUntested('example-soup')).toBe(true);
});

test('a cook ends even when its recipes cannot be marked', async () => {
  await nobodyHasCooked('example-soup');
  const simmer = encodeURIComponent('example-soup/simmer');
  await client.ask('POST', `${at}/steps/${simmer}`, { mark: 'done' });
  client.github.isDown = true;
  expect((await client.ask('POST', `${at}/finish`)).status).toBe(200);
  expect((await debrief()).cook.finished).toBe(true);
});

test('what was done the day before is in the record, and can be talked about', async () => {
  const mix = 'example-roast/example-butter/mix';
  expect((await say('Easier warm.', { level: 'step', id: mix })).status).toBe(204);
  await client.ask('POST', `${at}/finish`, { publish: await agreed() });
  const { steps, gaps } = recordFile();
  const row = steps.find(({ id }) => id === mix);
  expect(row).toMatchObject({ status: 'not-confirmed' });
  expect(row).not.toHaveProperty('planned');
  expect(gaps.map(({ about: step }) => step)).toContain(mix);
});

test('what was ticked is published, exactly as previewed', async () => {
  await client.ask('POST', `${at}/notes`, { text: 'Served late.' });
  await say('Just right.', SOUP);
  const { id } = await photo();
  const { id: other } = await photo();
  await client.ask('POST', `${at}/finish`);
  const ticked = { notes: true, feedback: true, photos: [id] };
  const preview = await (await look(ticked)).json<RecordPreview>();
  await publish(ticked);
  expect(recordFile()).toEqual(preview.record);
  expect(preview.record.feedback?.map(({ text }) => text)).toEqual(['Served late.', 'Just right.']);
  expect(client.github.text(`photos/${id}.jpg`)).toBe(new TextDecoder().decode(jpeg()));
  expect(client.github.files()).not.toHaveProperty([`photos/${other}.jpg`]);
});

test('what was added after somebody looked is not published until they look again', async () => {
  await client.ask('POST', `${at}/notes`, { text: 'Served late.' });
  const seen = await agreed({ notes: true });
  await client.ask('POST', `${at}/notes`, { text: 'Added since.' });
  const ended = await client.ask('POST', `${at}/finish`, { publish: seen });
  expect(ended.status).toBe(409);
  expect((await client.ask('POST', `${at}/publish`, seen)).status).toBe(409);
  expect(client.github.files()).not.toHaveProperty([`cooks/${client.cook}.json`]);
  expect((await publish({ notes: true })).status).toBe(201);
});

test('publishing without having looked is refused', async () => {
  await client.ask('POST', `${at}/finish`);
  expect((await client.ask('POST', `${at}/publish`, NOTHING_EXTRA)).status).toBe(422);
});

test('a row somebody typed for the day before is not in the record', async () => {
  vi.useRealTimers();
  const text = 'Ring Robin.';
  client = await cooking({ extraRows: [{ id: 'ring', text, anchor: { to: 'day-before' } }] });
  at = `/cooks/${client.cook}`;
  const { record } = await (await look()).json<RecordPreview>();
  expect(record.steps.map(({ id }) => id)).not.toContain('extra/ring');
  expect(JSON.stringify(record)).not.toContain('Robin');
});

test('a photo of another cook cannot be published with this one', async () => {
  const { id } = await (await addPhoto({ cook: undefined })).json<{ id: string }>();
  await client.ask('POST', `${at}/finish`);
  expect((await publish({ photos: [id] })).status).toBe(422);
});

test('a note that names an equipment make cannot be published', async () => {
  const [make = ''] = privacyRules.equipmentMakes;
  await client.ask('POST', `${at}/notes`, { text: `The ${make} ran hot.` });
  await client.ask('POST', `${at}/finish`);
  expect((await publish({ notes: true })).status).toBe(422);
  expect((await publish()).status).toBe(201);
});

test('if GitHub is down when a cook ends, it has ended and can be published later', async () => {
  client.github.isDown = true;
  const ended = await client.ask('POST', `${at}/finish`, { publish: await agreed() });
  expect(ended.status).toBe(503);
  expect((await debrief()).cook).toMatchObject({ finished: true, published: false });
  client.github.isDown = false;
  expect((await publish()).status).toBe(201);
});

test('a finished cook is listed until it is published, newest first', async () => {
  const listed = async () => {
    const { cooks } = await client.get<{ cooks: UnpublishedCook[] }>('GET', '/cooks/unpublished');
    return cooks.map(({ id }) => id);
  };
  expect(await listed()).toEqual([]);
  await client.ask('POST', `${at}/finish`);
  vi.setSystemTime(Date.now() + 60_000);
  const { plan } = client;
  const { id } = await client.get<{ id: string }>('POST', '/cooks', { plan, mode: 'home' });
  await client.ask('POST', `/cooks/${id}/finish`);
  expect(await listed()).toEqual([id, client.cook]);
  await publish();
  expect(await listed()).toEqual([id]);
});

test('the invented example cook has a debrief, and no record to publish', async () => {
  await client.ask('POST', `${at}/finish`);
  const example = await startCook();
  expect((await example.get('/debrief')).status).toBe(200);
  expect((await example.get('/record-preview')).status).toBe(409);
  await example.post('/finish');
  const { cooks } = await client.get<{ cooks: UnpublishedCook[] }>('GET', '/cooks/unpublished');
  expect(cooks.map(({ id }) => id)).toEqual([client.cook]);
});
