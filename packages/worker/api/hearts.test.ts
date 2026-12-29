/** Who has a heart to give, which only the private store says. */
import type { HeartList, Target } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { privateClient, type PrivateClient } from '../test/private.ts';

const SOUP: Target = { level: 'recipe', id: 'example-soup' };
/** Signs in, so what the list of people says about their heart changes nothing. */
const SAM = { id: 'sam', name: 'Samuel', heart: { face: 'hooded' } };

let client: PrivateClient;
beforeEach(async () => {
  client = await privateClient();
});

const give = async (by: string) =>
  (await client.ask('POST', '/hearts', { by, target: SOUP, on: true })).status;
const list = () => client.get<HeartList>('GET', '/hearts');
const saveKit = (kit: object, revision: number) =>
  client.get('PUT', '/private/people', {
    revision,
    household: {
      v: 1,
      people: [{ id: 'kit', name: 'Kit', ...kit }, SAM],
      ...{ groups: [], preferences: [], needs: [] },
    },
  });

test('nobody unknown, and nobody listed without a heart, can give one', async () => {
  expect(await give('kit')).toBe(422);
  await saveKit({}, 0);
  for (const by of ['kit', 'shared']) expect(await give(by)).toBe(422);
  expect((await list()).people.map(({ id }) => id)).toEqual(['sam', 'laura']);
});

test('somebody listed gives hearts while they have one, and it is remembered', async () => {
  await saveKit({ heart: { face: 'tousled' } }, 0);
  expect(await give('kit')).toBe(204);
  expect(await list()).toMatchObject({
    people: [
      { id: 'sam', name: 'Sam' },
      { id: 'laura', name: 'Laura' },
      { id: 'kit', name: 'Kit', face: 'tousled' },
    ],
    hearts: [{ by: 'kit', target: SOUP }],
  });
  expect((await list()).people[0]).not.toHaveProperty('face');

  await saveKit({}, 1);
  expect((await list()).hearts).toEqual([]);
  await saveKit({ heart: {} }, 2);
  expect((await list()).hearts).toHaveLength(1);
});

test('taking somebody off the list takes their hearts, and nobody else’s', async () => {
  await saveKit({ heart: {} }, 0);
  for (const by of ['kit', 'laura']) expect(await give(by)).toBe(204);
  const nobody = { v: 1, people: [], groups: [], preferences: [], needs: [] };
  const takeOff = (revision: number) =>
    client.ask('PUT', '/private/people', { revision, household: nobody });
  // A save that is refused, because somebody else saved first, deletes nothing.
  expect((await takeOff(0)).status).toBe(409);
  expect((await list()).hearts).toHaveLength(2);
  expect((await takeOff(1)).status).toBe(200);
  await saveKit({ heart: {} }, 2);
  expect((await list()).hearts.map(({ by }) => by)).toEqual(['laura']);
});
