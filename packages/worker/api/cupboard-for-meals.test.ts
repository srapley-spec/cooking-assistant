/** Meals using what was seen in the cupboard, once somebody has looked. All of it is invented. */
import type { Household } from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { beforeEach, expect, test, vi } from 'vitest';
import config from '../config/data-repository.json';
import { expectKept } from '../test/contracts.ts';
import { twoMeals, type TwoMeals } from '../test/meals.ts';
import { household } from '../test/private.ts';

const STOCK = 'stock-ml';
let meals: TwoMeals;
beforeEach(async () => {
  meals = await twoMeals();
});

const say = (mark: string, checked?: string[], plans = [meals.lunch, meals.soup]) =>
  meals.client.ask('PUT', `/shopping/${STOCK}`, { plans, mark, checked });
const stock = () => meals.line(STOCK);

async function live(avoid: string): Promise<void> {
  const needs: Household['needs'] = [
    { id: 'robin-need', who: 'robin', label: 'Need', avoid: [avoid] },
  ];
  await meals.client.get('PUT', '/private/people', {
    revision: 0,
    household: { ...household, needs },
  });
}

test('what was seen there is named, and nothing is in the house until somebody looks', async () => {
  expect(await stock()).toMatchObject({
    state: 'to-buy',
    cupboard: {
      seenOn: '2031-01-02',
      things: [{ text: 'Bouillon, Example, 500ml, 2 of them', dateOnLid: '2030-11' }],
    },
  });
  expect(await meals.line('leeks-count')).not.toHaveProperty('cupboard');
  expect(await meals.line('salt-some')).not.toHaveProperty('cupboard');
  await expectKept(
    await meals.client.ask('GET', '/shopping?from=2031-01-05'),
    'shopping-list-with-cupboard',
    'ok',
  );
});

test('once somebody has found it, every meal that needed it has it, and it can be undone', async () => {
  await expectKept(await say('use-cupboard'), 'shopping-use-cupboard', 'ok');
  expect(await stock()).toMatchObject({
    state: 'have',
    meals: [{ state: 'have' }, { state: 'have' }],
  });
  expect(await stock()).not.toHaveProperty('cupboard');
  await say('undo-have');
  expect(await stock()).toMatchObject({ state: 'to-buy', cupboard: {} });
});

test('once somebody has looked and it has to be bought, nobody is asked again', async () => {
  await expectKept(await say('not-in-cupboard'), 'shopping-not-in-cupboard', 'ok');
  expect((await say('not-in-cupboard')).status).toBe(204);
  expect((await stock()).state).toBe('to-buy');
  expect(await stock()).not.toHaveProperty('cupboard');
  await meals.client.ask('DELETE', `/plans/${meals.lunch}`);
  const { results } = await env.DB.prepare('SELECT plan_id FROM plan_not_in_cupboard').all();
  expect(results).toEqual([{ plan_id: meals.soup }]);
});

test('where somebody cannot have something, the packet has to be read first', async () => {
  await live('gluten');
  expect((await stock()).cupboard?.checks).toMatchObject([{ term: 'gluten' }]);
  await expectKept(await say('use-cupboard'), 'shopping-use-cupboard', 'conflict');
  expect((await say('use-cupboard', ['celery'])).status).toBe(409);
  expect((await stock()).state).toBe('to-buy');
  expect((await say('use-cupboard', ['gluten'])).status).toBe(204);
  expect((await stock()).state).toBe('have');
});

test('only the meals that still need it are checked for', async () => {
  await live('gluten');
  const coming = { ids: ['ash'], others: 0 };
  await meals.client.get('PUT', `/plans/${meals.soup}/coming`, { revision: 1, coming });
  await say('have', undefined, [meals.lunch]);
  expect((await say('use-cupboard')).status).toBe(204);
  expect((await stock()).state).toBe('have');
});

test('what its name says somebody cannot have is to buy, whatever is said', async () => {
  await live('bouillon');
  expect(await stock()).not.toHaveProperty('cupboard');
  expect((await say('use-cupboard', ['bouillon'])).status).toBe(409);
});

test('what the cupboard list lacks cannot be used from it', async () => {
  expect((await meals.say('leeks-count', 'use-cupboard')).status).toBe(409);
  expect((await meals.line('leeks-count')).state).toBe('to-buy');
});

test.each([null, 'not JSON', '{ "v": 1 }'])(
  'with no list, or one that is wrong (%s), everything is to buy',
  async (content) => {
    await meals.client.github.commitElsewhere({ 'config/cupboard.json': content });
    vi.useFakeTimers({
      toFake: ['Date'],
      now: Date.now() + (config.checkEverySeconds + 1) * 1000,
    });
    try {
      expect((await stock()).state).toBe('to-buy');
      expect(await stock()).not.toHaveProperty('cupboard');
    } finally {
      vi.useRealTimers();
    }
  },
);
