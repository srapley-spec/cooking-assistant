/** Talking a draft over before it is saved: what was said is kept with it, and told to the model. */
import type { Draft } from '@cooking-assistant/core';
import { beforeEach, expect, test, vi } from 'vitest';
import { cooking, type CookedClient } from '../test/cooked.ts';
import {
  ASKED,
  SAID_BACK,
  added,
  answering,
  ask,
  cookies,
  swap,
  asked,
  replied,
} from '../test/drafts.ts';
import { scriptedModel, toldTo } from '../test/model.ts';

let client: CookedClient;
beforeEach(async () => {
  client = await cooking();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

const read = (id: string) => client.get<Draft>('GET', `/drafts/${id}`);
const putBack = async (id: string) => (await client.ask('POST', `/drafts/${id}/put-back`)).status;

test('a question is answered and the draft is left alone, but for what was said', async () => {
  const id = await added();
  const before = await read(id);
  const answer = 'Nothing you have would do.';
  const corrected = { ...cookies, name: 'Typed but not saved' };
  const model = scriptedModel({ changes: [], answer });
  expect(await ask(model, id, { recipe: corrected })).toEqual({ answer });
  // The revision is the same, so what is on the screen can still be saved.
  expect(await read(id)).toEqual({ ...before, said: [asked(ASKED), replied(answer)] });
});

test('each message is answered in the light of the ones before it', async () => {
  const id = await added();
  const [first, second] = ['Is strong flour any good?', 'Plain, then.'];
  await ask(scriptedModel({ changes: [], answer: 'Plain is softer.' }), id, { text: first });
  const model = answering(...swap);
  await ask(model, id, { text: second });
  const before = [asked(first), replied('Plain is softer.')];
  expect(toldTo(model)).toMatchObject({ person: second, saidBefore: before });
  const all = [...before, asked(second), replied(SAID_BACK)];
  expect((await read(id)).said).toEqual(all);

  // Taking the change back is part of the talk too, or the model would think it was still there.
  await putBack(id);
  expect((await read(id)).said).toEqual([...all, asked('I put your last change back as it was.')]);
});

test('a long talk keeps only the newest of it', async () => {
  const id = await added();
  for (let turn = 0; turn < 12; turn += 1) {
    await ask(scriptedModel({ changes: [], answer: `Answer ${turn}` }), id, {
      text: `Ask ${turn}`,
    });
  }
  const { said = [] } = await read(id);
  expect(said).toHaveLength(20);
  expect(said[0]).toEqual(asked('Ask 2'));
  expect(said.at(-1)).toEqual(replied('Answer 11'));
});

test('two answers that arrive at the same moment are both kept', async () => {
  const id = await added();
  const say = (text: string) =>
    ask(scriptedModel({ changes: [], answer: `${text}!` }), id, { text });
  await Promise.all([say('One'), say('Two'), say('Three')]);
  expect((await read(id)).said).toHaveLength(6);
});
