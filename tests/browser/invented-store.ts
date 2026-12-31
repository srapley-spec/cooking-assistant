/**
 * A household with a plan, its shopping, its people and its kitchen, and a Worker that keeps them.
 * It starts from the contract examples the real Worker is held to, and remembers what is saved.
 */
import {
  countComing,
  type Coming,
  type Household,
  type Kitchen,
  type Mark,
  type Marks,
  type MealCook,
  type Plan,
  type PlanTimeline,
  type PrepTime,
  type StoredFrozenThing,
} from '@cooking-assistant/core';
import type { Page } from '@playwright/test';
import people from '../contracts/i2/people-read.json' with { type: 'json' };
import measured from '../contracts/i2/kitchen-measured.json' with { type: 'json' };
import kitchenRead from '../contracts/i2/kitchen-read.json' with { type: 'json' };
import shopping from '../contracts/i2/plans-shopping.json' with { type: 'json' };
import timeline from '../contracts/i2/plans-timeline-with-amounts.json' with { type: 'json' };
import proposals from '../contracts/i2/proposals-list.json' with { type: 'json' };
import hearts from '../contracts/i2/hearts-list-with-people.json' with { type: 'json' };
import running from '../contracts/i2/states/running.json' with { type: 'json' };
import { plan, recipes } from '../fixtures/index.ts';
import { answerDevice, REFUSED, TOKEN, type Answer, type Asked } from './invented-cook.ts';

export const PLAN = plan.id;

interface StoreAsked extends Omit<Asked, 'body'> {
  method: string;
  body: Record<string, unknown> | null;
}

export interface InventedStore {
  household: Household | null;
  kitchen: Kitchen | null;
  plan: Plan;
  coming: Coming | null;
  revision: number;
  /** The shopping lines already in the house. */
  have: Set<string>;
  /** Early steps said to be done or skipped. */
  marks: Marks;
  /** Early blocks whose timers are running. */
  started: PlanTimeline['started'];
  /** Where the last cook, or prep, was started. */
  cookedIn: unknown;
  /** Every change sent, as `PUT /plans/example`. */
  changes: string[];
  /**
   * While set, every change is refused this way, or only those to an address like `refusing`. Signing
   * in is let through: its last request can come after a test has set this.
   */
  refuseWith: Answer | null;
  refusing: RegExp;
  /** The cook made from the plan. */
  cook: MealCook | null;
  freezer: StoredFrozenThing[];
  /** When some of the prep could be done instead. */
  canGetAhead: PrepTime[];
}

export const CONFLICT: Answer = {
  status: 409,
  json: { v: 1, error: { code: 'conflict', message: 'Someone else changed this first.' } },
};

/** Everything sent that changes a meal, or starts one. */
export const mealChanges = ({ changes }: InventedStore): string[] =>
  changes.filter((change) => /\/(plans|cooks)/.test(change));

const saved = (home: InventedStore) => ({
  v: 1,
  revision: home.revision,
  plan: home.plan,
  coming: home.coming,
});

function savePlan(home: InventedStore, body: StoreAsked['body']): Answer {
  home.plan = { id: PLAN, ...(body?.['plan'] as Omit<Plan, 'id'>) };
  home.revision += 1;
  return { json: saved(home) };
}

function saveComing(home: InventedStore, body: StoreAsked['body']): Answer {
  const { household } = home;
  if (!household) return CONFLICT;
  const coming = body?.['coming'] as Coming;
  const counted = countComing(home.plan, { recipes, household, coming });
  Object.assign(home, { plan: counted.plan, coming, revision: home.revision + 1 });
  return { json: { ...saved(home), undecided: counted.undecided } };
}

function saveHave(home: InventedStore, { path, body }: StoreAsked): Answer {
  const line = decodeURIComponent(path.split('/').at(-1) ?? '');
  if (body?.['have'] === true) home.have.add(line);
  else home.have.delete(line);
  return { status: 204 };
}

function markStep(home: InventedStore, { path, body }: StoreAsked): Answer {
  const step = decodeURIComponent(path.split('/').at(-1) ?? '');
  const mark = body?.['mark'] as Mark | 'undo';
  const others = Object.fromEntries(Object.entries(home.marks).filter(([id]) => id !== step));
  const at = '2031-01-05T09:00:00+00:00';
  home.marks = mark === 'undo' ? others : { ...others, [step]: { mark, at, by: 'one' } };
  return { json: { v: 1, marks: home.marks } };
}

function saveHousehold(home: InventedStore, body: StoreAsked['body']): Answer {
  home.household = body?.['household'] as Household;
  return { json: { v: 1, revision: 1, household: home.household } };
}

function saveKitchen(home: InventedStore, body: StoreAsked['body']): Answer {
  home.kitchen = body?.['kitchen'] as Kitchen;
  return { json: { v: 1, revision: 1, kitchen: home.kitchen } };
}

const timelineOf = ({ marks, started, canGetAhead }: InventedStore) => ({
  ...timeline.responses.ok.body,
  timeline: { ...timeline.responses.ok.body.timeline, canGetAhead },
  ...{ marks, started },
});

function startPrep(home: InventedStore, { path, body }: StoreAsked): Answer {
  home.cookedIn = body?.['mode'];
  const block = decodeURIComponent(path.split('/').at(-1) ?? '');
  home.started = { [block]: { cook: 'example-cook', at: '2031-01-05T08:00:00+00:00' } };
  return { json: { v: 1, cook: 'example-cook' } };
}

function startCook(home: InventedStore, { body }: StoreAsked): Answer {
  home.cookedIn = body?.['mode'];
  return { json: { v: 1, id: 'example-cook' } };
}

const shoppingOf = ({ have }: InventedStore) => ({
  v: 1,
  lines: shopping.responses.ok.body.lines.map((line) => ({ ...line, have: have.has(line.id) })),
});

const placeOf = ({ plan: { id, menu, date }, cook }: InventedStore) => ({
  ...{ v: 1, plan: id, menu, date, name: 'Example lunch' },
  cook,
});

type Answerer = (home: InventedStore, asked: StoreAsked) => Answer;

const ANSWERS: [string, RegExp, Answerer][] = [
  ['GET', /\/devices\/me$/, () => ({ json: { v: 1, person: 'one', people: ['one', 'shared'] } })],
  ['GET', /\/hearts$/, () => ({ json: hearts.responses.ok.body })],
  // Nothing saved since the site was built.
  ['GET', /\/library$/, () => ({ json: { v: 1, recipes: {}, menus: {} } })],
  ['GET', /\/proposals$/, () => ({ json: proposals.responses.ok.body })],
  ['GET', /\/people$/, ({ household }) => ({ json: { v: 1, revision: 1, household } })],
  ['PUT', /\/people$/, (home, { body }) => saveHousehold(home, body)],
  ['GET', /\/kitchen$/, ({ kitchen }) => ({ json: { v: 1, revision: 1, kitchen } })],
  ['GET', /\/kitchen\/measured$/, () => ({ json: measured.responses.ok.body })],
  ['PUT', /\/kitchen$/, (home, { body }) => saveKitchen(home, body)],
  ['GET', /\/freezer$/, ({ freezer }) => ({ json: { v: 1, things: freezer } })],
  ['GET', /\/timeline$/, (home) => ({ json: timelineOf(home) })],
  ['POST', /\/plans\/[^/]+\/steps\//, markStep],
  ['POST', /\/prep\//, startPrep],
  ['GET', /\/plans\/[^/]+\/meal$/, (home) => ({ json: placeOf(home) })],
  ['GET', /\/shopping$/, (home) => ({ json: shoppingOf(home) })],
  ['PUT', /\/shopping\//, saveHave],
  ['PUT', /\/coming$/, (home, { body }) => saveComing(home, body)],
  ['POST', /\/plans$/, (home, { body }) => savePlan(home, body)],
  ['PUT', /\/plans\/[^/]+$/, (home, { body }) => savePlan(home, body)],
  ['GET', /\/plans\/[^/]+$/, (home) => ({ json: saved(home) })],
  ['GET', /\/cooks\/[^/]+\/state$/, () => ({ json: running })],
  ['POST', /\/cooks$/, startCook],
];

function answer(home: InventedStore, asked: StoreAsked): Answer {
  if (!asked.signedIn) return answerDevice(asked as Asked);
  if (asked.method !== 'GET') home.changes.push(`${asked.method} ${asked.path}`);
  if (home.refuseWith && asked.method !== 'GET' && home.refusing.test(asked.path))
    return home.refuseWith;
  const found = ANSWERS.find(([method, path]) => method === asked.method && path.test(asked.path));
  return found ? found[2](home, asked) : answerDevice(asked as Asked);
}

export async function inventStore(page: Page): Promise<InventedStore> {
  const home: InventedStore = {
    household: people.responses.ok.body.household as Household,
    kitchen: kitchenRead.responses.ok.body.kitchen as Kitchen,
    plan,
    coming: null,
    revision: 1,
    have: new Set(),
    marks: {},
    started: {},
    cookedIn: null,
    changes: [],
    refuseWith: null,
    refusing: /^\/(?!devices)/,
    cook: null,
    canGetAhead: [],
    freezer: [],
  };
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const { pathname: path } = new URL(request.url());
    const signedIn = request.headers()['authorization'] === `Bearer ${TOKEN}`;
    const body = request.postDataJSON() as StoreAsked['body'];
    const asked = { method: request.method(), path: path.replace('/api/v1', ''), body, signedIn };
    if (!signedIn && !path.includes('/devices')) return route.fulfill(REFUSED);
    return route.fulfill(answer(home, asked));
  });
  return home;
}
