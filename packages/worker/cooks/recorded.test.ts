/** A meal that was written up afterwards: it has a public record, and the app never ran it. */
import type { CookRecord, Debrief, MealPlace } from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { beforeEach, expect, test } from 'vitest';
import { cook as lunch } from '../../../tests/fixtures/index.ts';
import resetCopy from '../migrations/0011_copy_cook_records.sql?raw';
import { privateClient, type PrivateClient } from '../test/private.ts';

const AT = '/cooks/written-up';
const FILE = 'cooks/written-up.json';
const record: CookRecord = {
  ...lunch,
  id: 'written-up',
  steps: [...lunch.steps, { id: 'extra/lay-table', text: 'Lay the table.', status: 'done' }],
  gaps: [{ about: 'starter', text: 'Who made the bread.' }],
};

let client: PrivateClient;
beforeEach(async () => {
  client = await privateClient();
  await client.github.commitElsewhere({ [FILE]: JSON.stringify(record) });
  await env.DB.prepare('DELETE FROM data_head').run();
});
const debrief = () => client.get<Debrief>('GET', `${AT}/debrief`);

test('it opens to talk over, as finished and public already', async () => {
  const { cook, gaps, feedback } = await debrief();
  expect(cook).toEqual({
    ...{ id: 'written-up', name: 'Example lunch', menu: 'example-lunch', date: '2031-01-05' },
    ...{ dishes: ['example-soup'], finished: true, published: true },
  });
  expect(gaps).toEqual(record.gaps);
  expect(feedback).toEqual([]);
});

test('its other stages know which meal it was', async () => {
  expect(await client.get<MealPlace>('GET', `${AT}/meal`)).toMatchObject({
    ...{ plan: null, menu: 'example-lunch', name: 'Example lunch', date: '2031-01-05' },
    cook: { id: 'written-up', state: 'finished' },
  });
});

test('what people say of it is kept beside the record, which stays as it was', async () => {
  const before = client.github.files();
  const say = (id: string) => {
    const target = { level: 'recipe', id };
    return client.ask('POST', `${AT}/feedback`, { text: 'Lovely.', target, verdict: 'keep' });
  };
  expect((await say('example-soup')).status).toBe(204);
  expect((await say('extra')).status).toBe(422);
  expect((await client.ask('POST', `${AT}/notes`, { text: 'Robin did.' })).status).toBe(204);
  expect((await debrief()).feedback).toMatchObject([{ text: 'Lovely.' }, { text: 'Robin did.' }]);
  expect(client.github.files()).toEqual(before);
});

test('it opens with GitHub down, once it has been copied', async () => {
  await debrief();
  await env.DB.prepare('UPDATE data_head SET checked_at = 0').run();
  client.github.isDown = true;
  expect((await debrief()).cook.name).toBe('Example lunch');
});

test('a copy made before records were copied brings them in, though nothing was committed', async () => {
  await client.get('GET', '/library');
  await env.DB.prepare('DELETE FROM data_files WHERE path = ?').bind(FILE).run();
  await env.DB.prepare('UPDATE data_head SET checked_at = 0').run();
  expect((await client.ask('GET', `${AT}/debrief`)).status).toBe(404);
  await env.DB.exec(resetCopy.replaceAll(/^--.*\n/gm, ''));
  expect((await debrief()).cook.name).toBe('Example lunch');
});

test.each([
  ['is not a record', '{}'],
  ['is not JSON', 'oops'],
])('a file that %s is no meal', async (_, text) => {
  await client.github.commitElsewhere({ [FILE]: text });
  expect((await client.ask('GET', `${AT}/debrief`)).status).toBe(404);
  expect((await client.ask('GET', `${AT}/meal`)).status).toBe(404);
});
