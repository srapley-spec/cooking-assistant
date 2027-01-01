/** A draft of some cookies to talk over and change, shared by the tests that do. */
import { env } from 'cloudflare:workers';
import type { DraftFlag, Recipe } from '@cooking-assistant/core';
import { runJob } from '../assistant/run.ts';
import { addDraft } from '../store/drafts.ts';
import { scriptedModel, type ScriptedModel } from './model.ts';

export const ASKED = 'I have plain flour and strong white flour but no self raising.';
export const ID = 'new-cookies';
export const cookies: Recipe = {
  ...{ v: 1, id: ID, name: 'New cookies', serves: 4, source: { title: 'Invented for tests' } },
  contains: ['gluten', 'wheat'],
  ingredients: [
    { id: 'chips', item: 'chocolate chips', quantity: 75, unit: 'g' },
    { id: 'flour', item: 'self-raising flour', quantity: 150, unit: 'g' },
  ],
  steps: [
    { id: 'mix', text: 'Mix in the self-raising flour.', kind: 'action', uses: ['flour'] },
    { id: 'shape', text: 'Shape into balls.', kind: 'action' },
  ],
};
export const change = (path: string, value: object | string | number | null, recipe = ID) => ({
  ...{ recipe, path, value },
  reason: 'There is no self-raising flour.',
});
export const swap = [
  change('ingredients/flour/item', 'plain flour'),
  change('ingredients/baking-powder', {
    ...{ id: 'baking-powder', item: 'baking powder' },
    ...{ quantity: 2, unit: 'tsp' },
  }),
  change('steps/mix/text', 'Mix in the plain flour and baking powder.'),
  change('steps/mix/uses', ['flour', 'baking-powder']),
];

const source = { text: 'Cookies.', notes: 'Chewy.', images: [] };
export const added = (recipe = cookies, flags: DraftFlag[] = [], parts: Recipe[] = []) =>
  addDraft(env, { ...{ recipe, parts, flags, source }, isExample: false });
/** `recipe` is the draft as it stands on the screen. */
export const ask = (
  model: ScriptedModel,
  draft: string,
  {
    recipe = cookies,
    parts = [] as Recipe[],
    text = ASKED,
    revision = undefined as number | undefined,
  } = {},
) =>
  runJob(
    env,
    model,
    { job: 'change-draft', text, context: { draft, revision, recipe, parts } },
    'sam',
  );
/** The same answer twice: once more after it is refused. */
export const SAID_BACK = 'Done, with baking powder to make it rise.';
export const answering = (...changes: object[]) =>
  scriptedModel({ changes, answer: SAID_BACK }, { changes, answer: SAID_BACK });

export const asked = (text: string) => ({ by: 'person', text });
export const replied = (text: string) => ({ by: 'assistant', text });
