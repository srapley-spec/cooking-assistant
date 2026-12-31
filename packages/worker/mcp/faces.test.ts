/** Saying whose picture is whose. The pairings here are arbitrary, and the third person invented. */
import type { HeartList, Household, Proposal } from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { beforeEach, expect, test } from 'vitest';
import type { FaceOf } from '../proposals/types.ts';
import { addProposals } from '../store/proposals.ts';
import { fakeGitHub } from '../test/github.ts';
import { household, privateClient, withVisitors, type PrivateClient } from '../test/private.ts';
import { assistantsPage, connect, use, wordsOf } from '../test/voice.ts';

const ALL: FaceOf[] = [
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

const give = (faces: object[]) => use(token, 'suggest_faces', { faces });
const waiting = async () =>
  (await client.get<{ proposals: Proposal[] }>('GET', '/proposals')).proposals;
/** One left from when these waited for a yes. */
const suggestedBefore = async (faces: FaceOf[]) => {
  const shown = { title: 'Whose picture is whose', target: null, before: '', after: '' };
  const change = { kind: 'faces', faces } as const;
  await addProposals(env, [{ change, shown, was: null, reason: '', from: 'voice' }]);
};
const people = async () => (await client.get<HeartList>('GET', '/hearts')).people;
const list = async () =>
  (await client.get<{ household: Household | null }>('GET', '/private/people')).household;

test('everyone has a picture as soon as a person says who is who, with nothing to accept', async () => {
  await suggestedBefore(ALL);
  expect(wordsOf(await give(ALL))).toContain(
    'In the app now. Sam: hood, Laura: hood, Kit: glasses.',
  );
  expect(await people()).toEqual([
    { id: 'sam', name: 'Sam', face: 'hooded' },
    { id: 'laura', name: 'Laura', face: 'hooded' },
    { id: 'kit', name: 'Kit', face: 'tousled' },
  ]);
  expect(await waiting()).toEqual([]);
});

test('any other suggestion goes on waiting for its yes', async () => {
  const other = { recipe: 'example-soup', path: 'name', after: 'Soup', reason: 'Shorter.' };
  await use(token, 'propose_change', other);
  await suggestedBefore(ALL);
  await give(ALL);
  expect((await waiting()).map(({ kind }) => kind)).toEqual(['recipe']);
});

test('somebody added this way can love a recipe', async () => {
  await give(ALL);
  const heart = { by: 'kit', target: { level: 'recipe', id: 'example-soup' } };
  await client.ask('POST', '/hearts', { ...heart, on: true });
  expect((await client.get<HeartList>('GET', '/hearts')).hearts).toEqual([heart]);
});

test('a picture somebody chose is kept', async () => {
  await client.ask('PUT', '/devices/me', { person: 'sam' });
  await client.ask('PUT', '/devices/me/face', { face: 'wavy' });
  expect(wordsOf(await give(ALL))).toContain('In the app now. Laura: hood, Kit: glasses.');
  expect((await people()).map(({ face }) => face)).toEqual(['wavy', 'hooded', 'tousled']);
  const again = await give(ALL);
  expect(again.result.isError).toBe(true);
  expect(wordsOf(again)).toBe('Everyone named has a picture already.');
});

test('somebody listed already is not added again, and nothing said about them is lost', async () => {
  const sammy = { id: 'sam', name: 'Sammy', eatsHere: true };
  const listed = { ...withVisitors, people: [...withVisitors.people, sammy] };
  await client.get('PUT', '/private/people', { revision: 0, household: listed });
  await give([
    { name: 'kit', face: 'tousled' },
    { name: 'Sammy', face: 'tousled' },
  ]);
  const [robin, ash, kit, sam] = listed.people;
  expect(await list()).toEqual({
    ...listed,
    people: [
      { id: 'laura', name: 'Laura', eatsHere: true },
      ...[robin, ash, { ...kit, heart: { face: 'tousled' } }, sam],
    ],
  });
  expect((await people())[0]).toEqual({ id: 'sam', name: 'Sam', face: 'tousled' });
});

test('a picture somebody chose is kept, even one chosen while this was waiting', async () => {
  await client.get('PUT', '/private/people', { revision: 0, household });
  await suggestedBefore([
    { name: 'Kit', face: 'tousled' },
    { name: 'Laura', face: 'hooded' },
  ]);
  const chosen = household.people.map((one) =>
    one.name === 'Kit' ? { ...one, heart: { face: 'wavy' } } : one,
  );
  const changed = { ...household, people: chosen };
  await client.get('PUT', '/private/people', { revision: 1, household: changed });
  const id = (await waiting())[0]?.id ?? '';
  expect((await client.ask('POST', `/proposals/${id}/accept`)).status).toBe(204);
  expect((await list())?.people).toEqual(chosen);
  expect((await people()).map(({ face }) => face)).toEqual([undefined, 'hooded', 'wavy']);
});

test.each([
  ['two spellings of one name', ['Zoë', 'Zoe'], 'Zoe is named twice.'],
  ['two names for one sign-in', ['Sam', 'Sammy'], 'Sammy is named twice.'],
  ['a name two people have', ['Ellis'], 'More than one person is called Ellis.'],
])('%s is refused, saying why', async (_, names, why) => {
  const more = [
    { id: 'sam', name: 'Sammy' },
    { id: 'ellis', name: 'Ellis' },
    { id: 'ellis-2', name: 'Ellis' },
  ];
  await client.get('PUT', '/private/people', {
    revision: 0,
    household: { ...withVisitors, people: [...withVisitors.people, ...more] },
  });
  const answer = await give(names.map((name) => ({ name, face: 'hooded' })));
  expect(answer.result.isError).toBe(true);
  expect(wordsOf(answer)).toBe(why);
  expect((await people()).some(({ face }) => face)).toBe(false);
});

test.each([
  [[]],
  [[{ name: 'Kit', face: 'a stranger' }]],
  [[{ name: ' ', face: 'hooded' }]],
  [[ALL[2], { name: 'kit', face: 'hooded' }]],
])('%j is refused, and keeps nothing', async (faces) => {
  expect((await give(faces as object[])).result.isError).toBe(true);
  expect(await list()).toBeNull();
});
