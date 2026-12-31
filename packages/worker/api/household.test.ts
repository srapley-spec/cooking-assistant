import { env } from 'cloudflare:workers';
import type { SavedHousehold, SavedKitchen } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import homeKitchen from '../config/home-kitchen.json';
import { addPreference, getHousehold } from '../store/household.ts';
import {
  household,
  kitchen,
  privateClient,
  withVisitors,
  type PrivateClient,
} from '../test/private.ts';

let client: PrivateClient;
beforeEach(async () => {
  client = await privateClient();
});

const DOCUMENTS = [
  ['/private/people', 'household', household, null],
  ['/private/kitchen', 'kitchen', kitchen, homeKitchen],
] as const;

test.each(DOCUMENTS)(
  '%s starts as it should, then holds what was saved',
  async (path, key, body, first) => {
    expect(await client.get('GET', path)).toEqual({ v: 1, revision: 0, [key]: first });
    const saved = { v: 1, revision: 1, [key]: body };
    expect(await client.get('PUT', path, { revision: 0, [key]: body })).toEqual(saved);
    expect(await client.get('GET', path)).toEqual(saved);
    const again = await client.get('PUT', path, { revision: 1, [key]: body });
    expect(again).toMatchObject({ revision: 2 });
  },
);

test('whoever signs in is always listed and eats here, though nobody added them', async () => {
  const listed = async () =>
    (await client.get<SavedHousehold>('GET', '/private/people')).household?.people;
  await client.get('PUT', '/private/people', { revision: 0, household: withVisitors });
  const sam = { id: 'sam', name: 'Sam', eatsHere: true };
  const laura = { id: 'laura', name: 'Laura', eatsHere: true };
  expect(await listed()).toEqual([sam, laura, ...withVisitors.people]);
  const people = [...withVisitors.people, { id: 'sam', name: 'Sammy', eatsHere: false }];
  await client.get('PUT', '/private/people', {
    ...{ revision: 1, household: { ...withVisitors, people } },
  });
  expect(await listed()).toEqual([laura, ...withVisitors.people, { ...sam, name: 'Sammy' }]);
});

test.each(DOCUMENTS)('%s is never overwritten from an old copy', async (path, key, body) => {
  const save = (revision: number) => client.ask('PUT', path, { revision, [key]: body });
  expect((await save(3)).status).toBe(409);
  expect((await save(0)).status).toBe(200);
  expect((await save(0)).status).toBe(409);
  expect((await save(1)).status).toBe(200);
  expect((await save(1)).status).toBe(409);
});

test('two people saving at once cannot both win', async () => {
  const save = () => client.ask('PUT', '/private/kitchen', { revision: 0, kitchen });
  const statuses = (await Promise.all([save(), save()])).map(({ status }) => status);
  expect(statuses.sort()).toEqual([200, 409]);
});

test('two foods in one entry are refused, because an ingredient would match neither', async () => {
  const needs = [{ id: 'one', who: 'robin', label: 'Invented', avoid: ['nuts, celery'] }];
  const body = { revision: 0, household: { ...household, needs } };
  const response = await client.ask('PUT', '/private/people', body);
  expect(response.status).toBe(422);
  expect(await response.json()).toMatchObject({
    error: { details: [{ path: 'needs/0/avoid/0' }] },
  });
});

test.each(DOCUMENTS)(
  '%s that is wrong is refused with the reason, and not stored',
  async (path, key) => {
    const response = await client.ask('PUT', path, { revision: 0, [key]: { v: 1 } });
    expect(response.status).toBe(422);
    const { error } = await response.json<{ error: { details: unknown[] } }>();
    expect(error.details.length).toBeGreaterThan(0);
    expect(await client.get('GET', path)).toMatchObject({ revision: 0 });
  },
);

test('the kitchen and the people do not mix', async () => {
  await client.get('PUT', '/private/kitchen', { revision: 0, kitchen });
  expect((await client.get<SavedHousehold>('GET', '/private/people')).household).toBeNull();
  expect((await client.get<SavedKitchen>('GET', '/private/kitchen')).kitchen).toEqual(kitchen);
});

test('a confirmed preference is added, and replaces what was said about the same thing', async () => {
  const soft = { who: 'robin', kind: 'vegetable-doneness', option: 'soft' };
  await expect(addPreference(env, soft)).rejects.toMatchObject({ code: 'conflict' });
  await client.get('PUT', '/private/people', { revision: 0, household });
  await addPreference(env, soft);
  await addPreference(env, { ...soft, option: 'crunchy' });
  const { revision, household: now } = await getHousehold(env);
  expect(revision).toBe(3);
  expect(now?.preferences).toHaveLength(household.preferences.length + 1);
  expect(now?.preferences.at(-1)).toMatchObject({ who: 'robin', option: 'crunchy' });
  await expect(addPreference(env, { ...soft, who: 'gone' })).rejects.toMatchObject({
    code: 'invalid',
  });
});
