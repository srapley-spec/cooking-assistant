/** Changing a saved recipe for good: what is suggested, what is refused, and saving it together. */
import { env } from 'cloudflare:workers';
import type { Proposal, Recipe } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { propose } from '../proposals/propose.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { scriptedModel, toldTo, type ScriptedModel } from '../test/model.ts';
import { household } from '../test/private.ts';
import rules from '../../../tools/config/privacy.json';
import { runJob } from './run.ts';

const SOUP = 'example-soup';
const ROAST = 'example-roast';
const BUTTER = 'example-butter';

let client: CookedClient;
beforeEach(async () => {
  client = await cooking();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.useRealTimers());

const change = (path: string, value: unknown, recipe = SOUP) => ({
  ...{ recipe, path, value },
  reason: 'As asked.',
});
const ask = (model: ScriptedModel, recipe = SOUP) =>
  runJob(env, model, { job: 'change-recipe', text: 'Fewer leeks.', context: { recipe } }, 'sam');
/** The one answer, given twice: once more after it is refused. */
const answering = (...changes: object[]) => scriptedModel({ changes }, { changes });

async function suggested(changes: object[], recipe = SOUP): Promise<string[]> {
  const { proposals = [] } = await ask(answering(...changes), recipe);
  return proposals.map(({ id }) => id);
}
const together = (ids: string[]) => client.ask('POST', '/proposals/accept', { ids });
const waiting = async (recipe = SOUP) =>
  (await client.get<{ proposals: Proposal[] }>('GET', `/proposals?recipe=${recipe}`)).proposals;
const saved = (id = SOUP) => client.github.json<Recipe>(`recipes/${id}.json`);
const commitRecipe = async (recipe: Recipe) => {
  await client.github.commitElsewhere({ [`recipes/${recipe.id}.json`]: JSON.stringify(recipe) });
  await env.DB.prepare('DELETE FROM data_head').run();
};

const fewer = change('ingredients/leeks/quantity', 2);
const sooner = change('steps/simmer/minutes', 15);

test('a change is suggested before and after, and the recipe stays as it is', async () => {
  const before = saved();
  const { proposals } = await ask(answering(fewer, sooner));
  expect(proposals).toMatchObject([
    { kind: 'recipe', status: 'waiting', before: '3', after: '2' },
    { kind: 'recipe', status: 'waiting', before: '20 minutes', after: '15 minutes' },
  ]);
  expect(saved()).toEqual(before);
});

test('several changes are saved in one commit, without the reasons', async () => {
  const ids = await suggested([fewer, sooner]);
  const { head } = client.github;
  expect((await together(ids)).status).toBe(204);
  expect(client.github.head).not.toBe(head);
  expect(saved().ingredients[0]?.quantity).toBe(2);
  expect(saved().steps.find(({ id }) => id === 'simmer')?.minutes).toBe(15);
  expect(client.github.message()).toBe('Change recipe: Example soup\n\nConfirmed by: shared');
  expect(await waiting()).toEqual([]);
});

const asNew = (ids: string[], name: string, recipe = SOUP) =>
  client.ask('POST', '/proposals/accept-as-new', { ids, recipe, name });

test('the changed recipe can be saved as a new one, and the stored one is left alone', async () => {
  const before = saved();
  const ids = await suggested([fewer, sooner]);
  const response = await asNew(ids, ' Light soup ');
  expect(response.status).toBe(201);
  expect(await response.json()).toMatchObject({ id: 'light-soup' });
  expect(saved()).toEqual(before);
  const { source, ...added } = saved('light-soup');
  expect(added).toMatchObject({ id: 'light-soup', name: 'Light soup', serves: before.serves });
  expect(added.ingredients[0]?.quantity).toBe(2);
  expect(source).toMatchObject({ title: before.source.title });
  expect(source.note).toMatch(/Changed from Example soup\.$/);
  expect(client.github.message()).toBe('Add recipe: Light soup\n\nConfirmed by: shared');
  expect(await waiting()).toEqual([]);
});

test('a changed part goes with the new recipe, and the dishes that share it keep theirs', async () => {
  const [roast, butter] = [saved(ROAST), saved(BUTTER)];
  const less = change('ingredients/butter/quantity', 50, BUTTER);
  const response = await asNew(await suggested([less], ROAST), 'Lean roast', ROAST);
  expect(response.status).toBe(201);
  expect([saved(ROAST), saved(BUTTER)]).toEqual([roast, butter]);
  const part = 'example-herb-butter-lean-roast';
  expect(saved(part).ingredients[0]?.quantity).toBe(50);
  expect(saved('lean-roast').parts).toEqual([{ recipe: part }]);
  expect(saved('lean-roast').steps[0]?.after).toEqual([`${part}/mix`]);
  expect(saved('lean-roast').steps.find(({ id }) => id === 'roast')?.probes).toEqual(
    roast.steps.find(({ id }) => id === 'roast')?.probes,
  );
});

test('what a person checked in the packets does not go with a changed recipe', async () => {
  await commitRecipe({ ...saved(), checkedFree: ['gluten'] });
  const flour = change('ingredients/flour', { id: 'flour', item: 'flour' });
  expect((await asNew(await suggested([flour]), 'Thick soup')).status).toBe(201);
  expect(saved('thick-soup')).not.toHaveProperty('checkedFree');
  expect(saved().checkedFree).toEqual(['gluten']);
});

test('a name that is taken, nothing, or private is refused, and the changes still wait', async () => {
  const ids = await suggested([fewer]);
  const { head } = client.github;
  expect((await asNew(ids, 'example SOUP')).status).toBe(409);
  expect((await asNew(ids, '  ')).status).toBe(422);
  expect((await asNew(ids, `Soup in a ${rules.equipmentMakes[0] ?? ''}`)).status).toBe(422);
  expect((await asNew(ids, 'Other', 'none')).status).toBe(404);
  expect((await asNew(ids, 'Other', ROAST)).status).toBe(422);
  expect(client.github.head).toBe(head);
  expect(await waiting()).toHaveLength(1);
});

test('what was turned down is left out of what is saved', async () => {
  const [first = '', second = ''] = await suggested([fewer, sooner]);
  await client.ask('POST', `/proposals/${second}/reject`);
  expect((await together([first, second])).status).toBe(409);
  expect((await together([first])).status).toBe(204);
  expect(saved().steps.find(({ id }) => id === 'simmer')?.minutes).toBe(20);
});

test('if one can no longer be made, none is', async () => {
  const ids = await suggested([fewer, sooner]);
  const soup = saved();
  await commitRecipe({
    ...soup,
    steps: soup.steps.map((step) => (step.id === 'simmer' ? { ...step, minutes: 25 } : step)),
  });
  expect((await together(ids)).status).toBe(409);
  expect(saved().ingredients[0]?.quantity).toBe(3);
  expect((await waiting()).map(({ status }) => status)).toEqual(['waiting', 'out-of-date']);
});

test('an ingredient can be left out, and the steps that used it follow', async () => {
  const ids = await suggested([
    change('ingredients/leeks', null),
    change('steps/chop/text', 'Slice the onions.'),
  ]);
  expect((await together(ids)).status).toBe(204);
  expect(saved().ingredients.map(({ id }) => id)).toEqual(['stock']);
  expect(saved().steps.flatMap(({ uses = [] }) => uses)).toEqual(['stock']);
});

test('a step can use an ingredient added just before it, and not without it', async () => {
  const cream = change('ingredients/cream', { id: 'cream', item: 'cream' });
  const uses = change('steps/ladle/uses', ['cream']);
  const [, second = ''] = await suggested([cream, uses]);
  expect((await together([second])).status).toBe(422);
  expect((await together((await waiting()).map(({ id }) => id))).status).toBe(204);
  expect(saved().steps.at(-1)?.uses).toEqual(['cream']);
});

const PROBE = 'steps/roast/probes/0';
test.each<[string, object]>([
  ['lowers a safe minimum', change(`${PROBE}/safeMinimum`, 60, ROAST)],
  ['puts a target below it', change(`${PROBE}/target`, 60, ROAST)],
  ['removes the check', change('steps/roast/probes', null, ROAST)],
  ['removes the step that checks', change('steps/roast', null, ROAST)],
  ['calls the food something else', change(`${PROBE}/food`, 'example-whole-joint', ROAST)],
  ['says it contains nothing', change('contains', [], ROAST)],
  ['says it suits a diet', change('diet', ['gluten-free'], ROAST)],
])('an answer that %s is refused, with everything beside it', async (_, unsafe) => {
  const harmless = change('summary', 'Different words.', ROAST);
  const model = answering(harmless, unsafe);
  await expect(ask(model, ROAST)).rejects.toMatchObject({ code: 'unavailable' });
  expect(toldTo(model, 1).lastAnswerWasRefusedBecause?.[0]?.path).toMatch(/^changes\/1/);
  expect(await waiting(ROAST)).toEqual([]);
});

test('a second change to the same place is refused, because it could never be saved', async () => {
  const again = change('ingredients/leeks', { id: 'leeks', item: 'onions', quantity: 2 });
  await expect(ask(answering(fewer, again))).rejects.toMatchObject({ code: 'unavailable' });
});

test('only the open recipe and its parts can be changed', async () => {
  const elsewhere = change('summary', 'New.', ROAST);
  await expect(ask(answering(elsewhere))).rejects.toMatchObject({ code: 'unavailable' });
  const ids = await suggested([change('summary', 'New.', BUTTER)], ROAST);
  expect((await waiting(ROAST)).map(({ id }) => id)).toEqual(ids);
  expect(await waiting(BUTTER)).toEqual([]);
});

test('no recipe is not found, and the model is not asked', async () => {
  const model = scriptedModel();
  await expect(ask(model, 'none')).rejects.toMatchObject({ code: 'not-found' });
  await expect(ask(model, 'constructor')).rejects.toMatchObject({ code: 'not-found' });
  expect(model.asked).toHaveLength(0);
});

test('a part says which other dishes would change with it', async () => {
  const butter = change('summary', 'New.', BUTTER);
  const cautions = async (recipe: string) =>
    (await ask(answering(butter), recipe)).proposals?.[0]?.cautions;
  expect(await cautions(ROAST)).toBeUndefined();
  expect(await cautions(BUTTER)).toEqual([
    `It is part of ${saved(ROAST).name}, so it changes there too.`,
  ]);
});

const cautionsOn = async (one: object, recipe: string) =>
  (await ask(answering(one), recipe)).proposals?.[0]?.cautions?.join('\n') ?? '';

test('a food put in place of another says to look at the temperature checks', async () => {
  const [first] = saved(ROAST).ingredients;
  const at = `ingredients/${first?.id ?? ''}`;
  const swapped = change(at, { ...first, item: 'duck' }, ROAST);
  expect(await cautionsOn(change(`${at}/item`, 'pheasant', ROAST), ROAST)).toContain('If pheasant');
  expect(await cautionsOn(swapped, ROAST)).toContain('stay as they are. If duck');
  expect(await cautionsOn(change(`${at}/note`, 'Large.', ROAST), ROAST)).toBe('');
});

const chicken = { id: 'chicken', item: 'chicken thighs', quantity: 4 };
test.each<[string, (soup: Recipe) => object]>([
  ['one more ingredient', () => change('ingredients/chicken', chicken)],
  ['the whole list', ({ ingredients }) => change('ingredients', [...ingredients, chicken])],
])(
  'a new food in %s says what may no longer be true, and that nothing checks it',
  async (_, add) => {
    await commitRecipe({ ...saved(), diet: ['vegetarian', 'gluten-free'], contains: ['milk'] });
    const cautions = await cautionsOn(add(saved()), SOUP);
    expect(cautions).toContain(
      'Example soup says it suits vegetarian and gluten-free and it contains milk. Check that is still true with chicken thighs.',
    );
    expect(cautions).toContain('Nothing in this recipe checks a temperature.');
  },
);

test('a new food in a part asks about every dish it is in, and so does a new part', async () => {
  await commitRecipe({ ...saved(ROAST), diet: ['gluten-free'] });
  const nuts = change('ingredients/nuts', { id: 'nuts', item: 'walnuts' }, BUTTER);
  const isAsked = `${saved(ROAST).name} says it suits gluten-free`;
  expect(await cautionsOn(nuts, ROAST)).toContain(isAsked);
  await commitRecipe({ ...saved(), diet: ['vegan'] });
  const part = change('parts', [{ recipe: BUTTER }]);
  expect(await cautionsOn(part, SOUP)).toContain(`still true with ${saved(BUTTER).name}`);
});

test('a change for one meal says the same about a new food', async () => {
  await commitRecipe({ ...saved(), diet: ['vegetarian'] });
  const { reason, ...added } = change('ingredients/chicken', chicken);
  await propose(env, { kind: 'meal', plan: client.plan, ...added }, { reason, from: 'app' });
  const about = `/proposals?plan=${client.plan}`;
  const { proposals } = await client.get<{ proposals: Proposal[] }>('GET', about);
  expect(proposals.at(-1)?.cautions?.join()).toContain('suits vegetarian');
});

test('the assistant can take off a diet that is no longer true', async () => {
  await commitRecipe({ ...saved(), diet: ['vegetarian', 'gluten-free'] });
  const ids = await suggested([
    change('ingredients/chicken', chicken),
    change('diet', ['gluten-free']),
  ]);
  expect((await together(ids)).status).toBe(204);
  expect(saved().diet).toEqual(['gluten-free']);
});

test('a new ingredient means nobody has checked it is gluten-free, and another change does not', async () => {
  await commitRecipe({ ...saved(), checkedFree: ['gluten'] });
  await together(await suggested([fewer]));
  expect(saved().checkedFree).toEqual(['gluten']);
  await together(await suggested([change('ingredients/herbs', { id: 'herbs', item: 'parsley' })]));
  expect(saved()).not.toHaveProperty('checkedFree');
});

test('a step that brings in flour means nobody has checked it is gluten-free', async () => {
  await commitRecipe({ ...saved(), checkedFree: ['gluten'] });
  const [step] = saved().steps;
  const text = 'Toss it all in seasoned wheat flour';
  await together(await suggested([change(`steps/${step?.id}/text`, text)]));
  expect(saved().steps[0]?.text).toBe(text);
  expect(saved()).not.toHaveProperty('checkedFree');
});

test('asking again takes the place of what was suggested here, and of nothing else', async () => {
  const said = change('summary', 'Said aloud.');
  const { reason, ...aloud } = said;
  await propose(env, { kind: 'recipe', ...aloud }, { reason, from: 'voice' });
  await suggested([fewer]);
  const model = scriptedModel({ changes: [sooner] }, { changes: [], answer: 'It is right.' });
  await ask(model);
  expect(toldTo(model).facts).toMatchObject({ suggested: [fewer] });
  const paths = async () => (await waiting()).map((one) => one.change?.path);
  expect(await paths()).toEqual(['summary', 'steps/simmer/minutes']);
  expect(await ask(model)).toEqual({ proposals: [], answer: 'It is right.' });
  expect(await paths()).toHaveLength(2);
});

test('the model is told the recipe with its parts, and nobody by name', async () => {
  await client.get('PUT', '/private/people', { revision: 0, household });
  const target = { level: 'recipe', id: BUTTER };
  const words = { by: 'sam', target, text: 'Ash found it salty.', verdict: 'change' };
  await client.ask('POST', `/cooks/${client.cook}/feedback`, words);
  const model = answering();
  await ask(model, ROAST);
  const { recipes, feedback } = toldTo(model).facts as { recipes: Recipe[]; feedback: object[] };
  expect(recipes.map(({ id }) => id)).toEqual([ROAST, BUTTER]);
  expect(feedback).toMatchObject([{ text: 'person-2 found it salty.' }]);
  expect(model.asked[0]?.input).not.toMatch(/Ash|"sam"/);
});

test('only changes to recipes can be saved together, and never an example', async () => {
  const [ids] = [await suggested([fewer])];
  const { change: { recipe, path } = { recipe: '', path: '' } } = (await waiting())[0] ?? {};
  const meal = { kind: 'meal', plan: client.plan, recipe, path, value: 1 } as const;
  const [other] = await propose(env, meal, { reason: 'Said.', from: 'app' });
  expect((await together([...ids, other?.id ?? ''])).status).toBe(422);
  await client.get('POST', '/assistant', {
    ...{ job: 'change-recipe', text: 'Less.', context: { recipe: SOUP } },
  });
  const [example] = await waiting();
  expect(example).toMatchObject({ example: true });
  expect((await together([example?.id ?? ''])).status).toBe(409);
});
