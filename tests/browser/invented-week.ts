/**
 * A household with meals on several days and one shopping list for them, worked out by the same
 * code as the Worker's from the invented recipes. It remembers what is said about the list.
 */
import {
  buyingProgress,
  cupboardFor,
  frozenFor,
  keptFor,
  shoppingAcross,
  shoppingList,
  type Cupboard,
  type Household,
  type KeptFrozen,
  type ListedPlan,
  type MealCook,
  type MealLine,
  type MealsShopping,
  type Plan,
  type SpareFood,
} from '@cooking-assistant/core';
import type { Page } from '@playwright/test';
import { plan as lunch, recipes } from '../fixtures/index.ts';
import type { Answer } from './invented-cook.ts';
import { inventStore, type InventedStore } from './invented-store.ts';

/** The day before the invented lunch: a Saturday. */
export const TODAY = new Date('2031-01-04T09:00:00Z');
export const LUNCH = lunch.id;
export const SOUP = 'example-soup-plan';

const [starter] = lunch.courses;
if (!starter) throw new Error('the invented lunch has a first course');

/** The soup of the lunch on its own, the day after. */
const soup: Plan = {
  ...{ v: 1, id: SOUP, name: 'Example soup', date: '2031-01-06', kitchen: 'home', headCount: 6 },
  courses: [{ ...starter, dishes: ['example-soup'], serveAt: '2031-01-06T12:30:00+00:00' }],
};

interface AskedOfWeek {
  method: string;
  path: string;
  query: URLSearchParams;
  body: Record<string, unknown> | null;
}

type Portions = Map<string, { quantity: number | null }>;

export class InventedWeek {
  plans: Plan[] = [lunch, soup];
  cook: MealCook | null = null;
  spare: SpareFood[] = [];
  /** By plan and line, as `plan/line`. */
  have = new Set<string>();
  sent: Portions = new Map();
  /** What meals keep of what is in the store's freezer. */
  kept: KeptFrozen[] = [];
  /** What was seen in the cupboard. */
  cupboard: Cupboard | null = null;
  /** By plan and line: looked for there, and to be bought. */
  notInCupboard = new Set<string>();
  /** Whose needs count at every meal. */
  eating: Household | null = null;
  /** Plans whose recipes have changed under them. */
  broken: string[] = [];
  changes: string[] = [];
  /** What was sent about the freezer, last. */
  frozenSent: AskedOfWeek['body'] = null;
  /** While set, every change is refused this way. */
  refuseWith: Answer | null = null;
  readonly store: InventedStore;

  constructor(store: InventedStore) {
    this.store = store;
  }

  private linesOf(plan: Plan): MealLine[] {
    const list = shoppingList(plan, recipes);
    if (!list.ok || this.broken.includes(plan.id)) return [];
    return list.lines.map((line) => ({
      ...line,
      have: this.have.has(`${plan.id}/${line.id}`),
      sent: this.sent.get(`${plan.id}/${line.id}`) ?? null,
      held: null,
      notInCupboard: this.notInCupboard.has(`${plan.id}/${line.id}`),
      frozen: keptFor(
        line,
        this.kept.filter((one) => one.plan === plan.id && one.line === line.id),
      ),
    }));
  }

  shopping(query: URLSearchParams): MealsShopping {
    const { eating, cupboard } = this;
    const withNeeds = (plans: readonly string[]) =>
      eating ? plans.map(() => ({ household: eating })) : [];
    const [only, from, to] = ['plan', 'from', 'to'].map((name) => query.get(name));
    const meals = this.plans
      .filter(({ id, date }) => (only ? id === only : date >= (from ?? '') && date <= (to ?? '9')))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((plan) => ({ plan: plan.id, lines: this.linesOf(plan) }));
    return {
      meals: meals.map(({ plan, lines }) => ({
        plan,
        problems: this.broken.includes(plan)
          ? [{ path: 'courses', message: 'there is no recipe "gone"' }]
          : [],
        ...buyingProgress(lines),
      })),
      lines: shoppingAcross(meals, {
        spare: this.spare,
        inCupboard: (line, plans) =>
          cupboard && cupboardFor(line, cupboard, { today: '2031-01-04', meals: withNeeds(plans) }),
        eating: withNeeds,
        frozenFor: (line, plans) =>
          frozenFor(line, this.store.freezer, {
            ...{ kept: this.kept, today: '2031-01-04' },
            meals: withNeeds(plans),
          }),
      }),
      spare: this.spare,
    };
  }

  listed(): ListedPlan[] {
    return this.plans.map((plan) => ({
      ...{ revision: 1, plan, coming: null },
      cook: plan.id === LUNCH ? this.cook : null,
    }));
  }

  /** Null for what is not about the week, which the rest of the household answers. */
  answer({ method, path, query, body }: AskedOfWeek): Answer | null {
    if (!/^\/(plans|shopping)/.test(path) || /\/(meal|timeline)$/.test(path)) return null;
    if (method !== 'GET') {
      this.changes.push(`${method} ${path}`);
      if (this.refuseWith) return this.refuseWith;
    }
    if (path === '/shopping') return { json: { v: 1, ...this.shopping(query) } };
    if (path.startsWith('/shopping/')) return this.say(path, method, body);
    if (path === '/plans' && method === 'GET') return { json: { v: 1, plans: this.listed() } };
    return this.changePlan(path, method, body);
  }

  private say(path: string, method: string, body: AskedOfWeek['body']): Answer {
    const [, , line = '', how] = path.split('/').map(decodeURIComponent);
    const what = how ?? line;
    if (how === 'frozen') {
      this.frozenSent = body;
      this.keep(line, body);
      return { status: 204 };
    }
    if (method === 'DELETE') this.spare = this.spare.filter(({ id }) => id !== what);
    else if (method === 'PUT') this.mark(what, body);
    else this.record(what, body);
    return { status: 204 };
  }

  /** All of it, for the first meal named. How it is shared out is the Worker's to test. */
  private keep(line: string, body: AskedOfWeek['body']): void {
    const [plan = ''] = body?.['plans'] as string[];
    this.kept.push({ plan, line, thing: body?.['thing'] as string, quantity: null, unit: null });
  }

  private mark(line: string, body: AskedOfWeek['body']): void {
    for (const plan of body?.['plans'] as string[]) {
      const mark = body?.['mark'] as string;
      if (mark === 'not-in-cupboard') this.notInCupboard.add(`${plan}/${line}`);
      else if (['have', 'use-cupboard'].includes(mark)) this.have.add(`${plan}/${line}`);
      else this.have.delete(`${plan}/${line}`);
    }
  }

  private record(what: string, body: AskedOfWeek['body']): void {
    const lines = body?.['lines'] as { plan: string; line: string; quantity: number | null }[];
    for (const { plan, line, quantity } of lines) {
      if (what === 'bought') this.have.add(`${plan}/${line}`);
      else this.sent.set(`${plan}/${line}`, { quantity });
    }
  }

  private changePlan(path: string, method: string, body: AskedOfWeek['body']): Answer {
    const id = path.split('/')[2] ?? `added-${this.plans.length}`;
    const before = this.plans.find((plan) => plan.id === id);
    const others = this.plans.filter((plan) => plan.id !== id);
    if (method === 'DELETE') {
      this.plans = others;
      return { status: 204 };
    }
    const plan = body ? { ...(body['plan'] as Omit<Plan, 'id'>), id } : before;
    if (!plan) return { status: 404, json: null };
    this.plans = [...others, plan];
    return { json: { v: 1, revision: 1, plan, coming: null } };
  }
}

export async function inventWeek(page: Page): Promise<InventedWeek> {
  const week = new InventedWeek(await inventStore(page));
  await page.clock.setFixedTime(TODAY);
  await page.route('**/api/v1/**', (route) => {
    const request = route.request();
    const { pathname, searchParams: query } = new URL(request.url());
    const path = pathname.replace('/api/v1', '');
    const body = request.postDataJSON() as AskedOfWeek['body'];
    const signedIn = 'authorization' in request.headers();
    const answer = signedIn ? week.answer({ method: request.method(), path, query, body }) : null;
    return answer ? route.fulfill(answer) : route.fallback();
  });
  return week;
}
