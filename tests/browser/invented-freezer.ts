/** A freezer that keeps what is sent to it. Everything in it is invented. */
import type { FrozenThing, StoredFrozenThing } from '@cooking-assistant/core';
import type { Page } from '@playwright/test';
import { signedInWith, type ContractWorker } from './contract-worker.ts';
import { CONFLICT } from './invented-store.ts';

/** The day it is in every test, so that nothing gets older by itself. */
const NOW = '2031-01-05T12:00:00Z';

const thing = (id: string, over: Partial<StoredFrozenThing>): StoredFrozenThing => ({
  ...{ id, revision: 1, name: id, amount: null, place: 'Top drawer', kind: null },
  ...{ frozen: null, bestBefore: null, unsure: false },
  ...over,
});

const exact = (day: string) => ({ from: day, to: day });

export const FROZEN: StoredFrozenThing[] = [
  thing('peas', { name: 'Peas', amount: { quantity: 1, unit: 'big bag' }, place: 'Bottom drawer' }),
  thing('thighs', {
    ...{ name: 'Example thighs', amount: { quantity: 8, unit: 'thighs' }, kind: 'meat' },
    frozen: exact('2030-08-02'),
  }),
  thing('leeks', {
    ...{ name: 'Leeks', amount: { quantity: 500, unit: 'g' }, kind: 'fruit-and-vegetables' },
    frozen: exact('2030-12-20'),
  }),
  thing('red', { name: 'Something red', amount: { quantity: 1, unit: 'tub' }, unsure: true }),
];

export interface InventedFreezer {
  things: StoredFrozenThing[];
  gone: Record<string, unknown>;
  /** While set, every change is refused as being out of date. */
  conflict: boolean;
  /** The next change is kept, but its answer never arrives. */
  loseAnswer: boolean;
  worker: ContractWorker;
}

type Sent = { things: (FrozenThing & { id: string })[] } & {
  thing: FrozenThing;
  revision: number;
  gone: unknown;
};

/** Changes what is there, and answers as the Worker does. */
function change(freezer: InventedFreezer, path: string, body: Sent) {
  const [, id = '', isGone] = /freezer\/([^/]+)(\/gone)?$/.exec(path) ?? [];
  if (id === '') {
    const isNew = (one: { id: string }) => freezer.things.every(({ id: is }) => is !== one.id);
    freezer.things.push(...body.things.filter(isNew).map((one) => ({ ...one, revision: 1 })));
    return { status: 201, json: { v: 1, things: freezer.things } };
  }
  if (isGone) {
    freezer.gone[id] = body.gone;
    return { status: 204 };
  }
  const saved = { ...body.thing, id, revision: body.revision + 1 };
  freezer.things = freezer.things.map((one) => (one.id === id ? saved : one));
  return { json: { v: 1, ...saved } };
}

export async function inventFreezer(page: Page, things = FROZEN): Promise<InventedFreezer> {
  await page.clock.setFixedTime(NOW);
  const worker = await signedInWith(page);
  const freezer: InventedFreezer = {
    things: [...things],
    gone: {},
    conflict: false,
    loseAnswer: false,
    worker,
  };
  await page.route(/\/api\/v1\/private\/freezer/, async (route) => {
    const request = route.request();
    if (request.method() === 'GET') {
      const here = freezer.things.filter(({ id }) => !freezer.gone[id]);
      return route.fulfill({ json: { v: 1, things: here } });
    }
    if (freezer.conflict) return route.fulfill(CONFLICT);
    const { pathname } = new URL(request.url());
    const answer = change(freezer, pathname, request.postDataJSON() as Sent);
    if (!freezer.loseAnswer) return route.fulfill(answer);
    freezer.loseAnswer = false;
    return route.abort();
  });
  return freezer;
}
