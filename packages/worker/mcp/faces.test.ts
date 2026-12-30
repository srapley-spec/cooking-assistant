/** Saying whose picture is whose. The pairings here are arbitrary, and the third person invented. */
import type { HeartList, Household, Proposal } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { fakeGitHub } from '../test/github.ts';
import { household, privateClient, type PrivateClient } from '../test/private.ts';
import { assistantsPage, connect, use, wordsOf } from '../test/voice.ts';

const ALL = [
  { name: 'Sam', face: 'hooded' },
  { name: 'Laura', face: 'hooded' },
  { name: 'Kit', face: 'tousled' },
];
let client: PrivateClient;
let token: string;
beforeEach(async () => {
  client = await privateClient();
  (await fakeGitHub()).elsewhere = assistantsPage;
  token = await connect();
});

const suggest = (faces: object[]) => use(token, 'suggest_faces', { faces });
const waiting = async () =>
  (await client.get<{ proposals: Proposal[] }>('GET', '/proposals')).proposals;
const accept = async () =>
  (await client.ask('POST', `/proposals/${(await waiting())[0]?.id ?? ''}/accept`)).status;
const people = async () => (await client.get<HeartList>('GET', '/hearts')).people;
const list = async () =>
  (await client.get<{ household: Household | null }>('GET', '/private/people')).household;

test('nothing changes until a person says yes, and then everyone has a picture', async () => {
  expect(wordsOf(await suggest(ALL))).toContain('Waiting for a yes in the app.');
  expect(await waiting()).toMatchObject([
    { kind: 'faces', from: 'voice', after: 'Sam: hood, Laura: hood, Kit: glasses' },
  ]);
  expect((await people()).filter(({ face }) => face)).toEqual([]);
  expect(await list()).toBeNull();
  expect(await accept()).toBe(204);
  expect(await people()).toEqual([
    { id: 'sam', name: 'Sam', face: 'hooded' },
    { id: 'laura', name: 'Laura', face: 'hooded' },
    { id: 'kit', name: 'Kit', face: 'tousled' },
  ]);
  expect(await waiting()).toEqual([]);
});

test('a picture somebody chose is kept, even one chosen while this was waiting', async () => {
  await client.ask('PUT', '/devices/me', { person: 'sam' });
  await client.ask('PUT', '/devices/me/face', { face: 'wavy' });
  await suggest(ALL);
  expect((await waiting())[0]?.after).toBe('Laura: hood, Kit: glasses');
  await client.ask('PUT', '/devices/me', { person: 'laura' });
  await client.ask('PUT', '/devices/me/face', { face: 'wavy' });
  expect(await accept()).toBe(204);
  expect((await people()).map(({ face }) => face)).toEqual(['wavy', 'wavy', 'tousled']);
  const again = await suggest(ALL);
  expect(again.result.isError).toBe(true);
  expect(wordsOf(again)).toBe('Everyone named has a picture already.');
});

test('somebody listed already is not added again, and nothing said about them is lost', async () => {
  const listed = { ...household, people: [...household.people, { id: 'sam', name: 'Sammy' }] };
  await client.get('PUT', '/private/people', { revision: 0, household: listed });
  await suggest([
    { name: 'kit', face: 'tousled' },
    { name: 'Sammy', face: 'tousled' },
  ]);
  expect(await accept()).toBe(204);
  const [robin, ash, kit, sam] = listed.people;
  expect(await list()).toEqual({
    ...listed,
    people: [robin, ash, { ...kit, heart: { face: 'tousled' } }, sam],
  });
  expect((await people())[0]).toEqual({ id: 'sam', name: 'Sam', face: 'tousled' });
});

test.each([
  [[]],
  [[{ name: 'Kit', face: 'a stranger' }]],
  [[{ name: ' ', face: 'hooded' }]],
  [[ALL[2], { name: 'kit', face: 'hooded' }]],
])('%j is refused, and keeps nothing', async (faces) => {
  expect((await suggest(faces as object[])).result.isError).toBe(true);
  expect(await waiting()).toEqual([]);
});
