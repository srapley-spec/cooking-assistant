/** Invented private data, and a signed-in client that can store it. */
import type { Household } from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { expect } from 'vitest';
import { kitchen, plan, recipes } from '../../../tests/fixtures/index.ts';
import comingJson from '../../../tests/private-examples/coming.json' with { type: 'json' };
import householdJson from '../../../tests/private-examples/household.json' with { type: 'json' };
import { markAll } from '../store/cooked.ts';
import { call, freshStore, signIn } from './app.ts';
import { fakeGitHub, type FakeGitHub } from './github.ts';

const listed = householdJson as Household;
const usual = (id: string, name: string) => ({ id, name, eatsHere: true });
/** Everybody usually eats here, so everybody's needs count until somebody is picked. */
export const household: Household = {
  ...listed,
  people: [
    usual('sam', 'Sam'),
    usual('laura', 'Laura'),
    ...listed.people.map(({ id, name }) => usual(id, name)),
  ],
};
/** The same people, of whom only those who sign in usually eat here. */
export const withVisitors = listed;
export const coming = comingJson;
export { kitchen, plan };

/** The invented plan as a screen sends it, before it has an id. */
export const newPlan: Omit<typeof plan, 'id'> & { id?: string } = { ...plan };
delete newPlan.id;

export interface PrivateClient {
  token: string;
  github: FakeGitHub;
  ask: (method: string, path: string, body?: unknown) => Promise<Response>;
  /** Asks, expects it to work, and gives the answer. */
  get: <T>(method: string, path: string, body?: unknown) => Promise<T>;
}

/** Which recipes nobody has cooked, as the screens are told. */
export const notCooked = async ({ get }: Pick<PrivateClient, 'get'>): Promise<string[]> =>
  (await get<{ notCooked: string[] }>('GET', '/library')).notCooked;

/** Every invented recipe has been cooked, for a test about those that have not. */
export const allCooked = (): Promise<void> =>
  markAll(env, new Map(Object.keys(recipes).map((id) => [id, true])));

export async function privateClient(): Promise<PrivateClient> {
  const github = await fakeGitHub();
  await freshStore();
  const { token } = await signIn();
  const ask: PrivateClient['ask'] = (method, path, body) => call(method, path, { token, body });
  return {
    token,
    github,
    ask,
    async get<T>(method: string, path: string, body?: unknown): Promise<T> {
      const response = await ask(method, path, body);
      expect(response.ok, `${method} ${path} answered ${response.status}`).toBe(true);
      return response.json<T>();
    },
  };
}
