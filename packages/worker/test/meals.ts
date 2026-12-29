/** Two invented meals on two days, and what a screen can do with the shopping for them. */
import type { LineForMeals, MealsShopping, SavedPlan } from '@cooking-assistant/core';
import { expect } from 'vitest';
import { newPlan, privateClient, type PrivateClient } from './private.ts';

export const FIRST_DAY = '2031-01-05';
export const NEXT_DAY = '2031-01-06';

/** One dish of the invented menu, on its own. */
export function soupAlone(date = NEXT_DAY) {
  const { v, kitchen, headCount, courses } = newPlan;
  const alone = courses.slice(0, 1).map((course) => ({
    ...course,
    serveAt: course.serveAt.replace(newPlan.date, date),
    dishes: ['example-soup'],
  }));
  return { v, date, kitchen, headCount, courses: alone };
}

export interface TwoMeals {
  client: PrivateClient;
  /** The whole invented menu, on the first day. */
  lunch: string;
  /** One dish of it, the day after. */
  soup: string;
  add: (plan: object) => Promise<string>;
  list: (query?: string) => Promise<MealsShopping>;
  line: (id: string, query?: string) => Promise<LineForMeals>;
  say: (id: string, mark: string, plans?: string[]) => Promise<Response>;
  /** As a screen does it: the meals that still have it to buy, at the amount each needs now. */
  send: (id: string) => Promise<void>;
}

export async function twoMeals(): Promise<TwoMeals> {
  const client = await privateClient();
  const add = async (plan: object) =>
    (await client.get<SavedPlan>('POST', '/plans', { plan })).plan.id;
  const lunch = await add(newPlan);
  const soup = await add(soupAlone());
  const list = (query = `from=${FIRST_DAY}`) =>
    client.get<MealsShopping>('GET', `/shopping?${query}`);
  async function line(id: string, query?: string) {
    const found = (await list(query)).lines.find((one) => one.id === id);
    if (!found) throw new Error(`${id} is not on the list`);
    return found;
  }
  async function send(id: string) {
    const { meals } = await line(id);
    const lines = meals
      .filter(({ state }) => state === 'to-buy')
      .map(({ plan, needed }) => ({ plan, line: id, quantity: needed }));
    expect((await client.ask('POST', '/shopping/sent', { lines })).status).toBe(204);
  }
  return {
    ...{ client, lunch, soup, add, list, line, send },
    say: (id, mark, plans = [lunch, soup]) => client.ask('PUT', `/shopping/${id}`, { plans, mark }),
  };
}
