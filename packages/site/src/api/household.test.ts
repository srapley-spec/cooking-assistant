import { expect, test } from 'vitest';
import type { ApiClient } from './client.ts';
import { getHousehold } from './household.ts';

const ANSWERS: Record<string, object> = {
  '/devices/me': { person: 'laura' },
  '/plans': { plans: [] },
  '/drafts': { drafts: [{}, {}] },
  '/proposals': {
    proposals: [{ status: 'waiting' }, { status: 'accepted' }, { status: 'rejected' }],
  },
  '/hearts': { hearts: [] },
  '/cooks/unpublished': { cooks: [] },
  '/assistant/work': { work: [{ state: 'working' }, { state: 'failed' }] },
};
const api = {
  activeCook: () => Promise.resolve(null),
  ask: (_: string, path: string) => Promise.resolve(ANSWERS[path]),
} as unknown as ApiClient;

test('only a proposal still waiting for an answer is counted as waiting', async () => {
  expect(await getHousehold(api)).toMatchObject({
    person: 'laura',
    draftsToCheck: 2,
    beingMade: 1,
    notMade: 1,
    proposedChanges: 1,
    incomplete: false,
  });
});
