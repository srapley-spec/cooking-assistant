import type { AssistantReply, Plan, Proposal } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { linkIn } from '../add/use-add-page.ts';
import { mealSummary } from '../meal/meal-summary.ts';
import { fitWithin } from '../photos/to-jpeg.ts';
import { addressFor } from './use-hand-off.ts';
import { toProposalView } from './use-proposals.ts';
import { describeProposals } from './words.ts';

const proposal = (over: Partial<Proposal> = {}): Proposal => ({
  id: 'one',
  status: 'waiting',
  kind: 'recipe',
  title: 'Longer',
  target: null,
  before: '10 minutes',
  after: '12 minutes',
  reason: 'It was pale.',
  from: 'app',
  at: '2027-01-03T12:00:00Z',
  ...over,
});
const reply = (over: Partial<AssistantReply>): AssistantReply => ({
  v: 1,
  usage: { spent: 0, cap: 0, currency: 'USD' },
  ...over,
});

test('the first link in what was pasted is found, without the punctuation after it', () => {
  expect(linkIn('See (https://example.test/a?b=1). Then https://example.test/c')).toBe(
    'https://example.test/a?b=1',
  );
  expect(linkIn('(https://example.test/Soup_(food)).')).toBe('https://example.test/Soup_(food)');
  expect(linkIn('Leek soup')).toBeUndefined();
});

test('a photo is made to fit and never enlarged', () => {
  expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
  expect(fitWithin(300, 400, 2000)).toEqual({ width: 300, height: 400 });
});

test('a reply is counted in words, and the assistant’s own answer is kept', () => {
  const both = [proposal(), proposal({ kind: 'feedback' })];
  expect(describeProposals(reply({ proposals: both }))).toMatch(/^1 thing you said and 1 change /);
  expect(describeProposals(reply({ proposals: both, answer: 'Two ideas.' }))).toMatch(
    /^Two ideas\. 1 thing/,
  );
  expect(describeProposals(reply({ answer: 'Already so.' }))).toBe('Already so.');
  expect(describeProposals(reply({}))).toMatch(/^It suggested no changes/);
});

test('a proposal says what is missing, and whose words it holds', () => {
  expect(toProposalView(proposal({ before: '' }))).toMatchObject({ before: null, example: false });
  expect(toProposalView(proposal({ after: '' })).after).toBeNull();
  expect(toProposalView(proposal({ by: 'laura' })).saidBy).toBe('Laura');
});

test('the opening words go in the address of an assistant that is known', () => {
  expect(addressFor('claude', 'What next?')).toBe('https://claude.ai/new?q=What+next%3F');
  expect(addressFor('nobody', 'What next?')).toBeNull();
});

test('a meal is summed up in a line, saying each time once', () => {
  const course = (serveAt: string, dishes: string[]) => ({
    id: serveAt,
    name: '',
    serveAt,
    dishes,
  });
  const plan = {
    courses: [
      course('2031-01-05T12:30:00+00:00', ['a']),
      course('2031-01-05T13:30:00+00:00', ['b', 'c']),
      course('2031-01-05T13:30:00+00:00', []),
    ],
    headCount: 1,
    kitchen: 'away',
  } as unknown as Plan;
  expect(mealSummary(plan)).toBe(
    '3 dishes · 1 person · eat at 12:30 and 13:30 · cooking somewhere else',
  );
});
