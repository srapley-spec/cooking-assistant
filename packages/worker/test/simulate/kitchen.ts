/** Starts a simulated meal through the real Worker: its recipes, a plan for it, and the cook. */
import type { CookState, Recipe, SavedPlan } from '@cooking-assistant/core';
import { expect } from 'vitest';
import { call, freshStore, signIn } from '../app.ts';
import { fakeGitHub, inventedFiles } from '../github.ts';
import { dataFiles, STARTS_AT, type Meal } from './meals.ts';

const MINUTE = 60_000;

export interface Started {
  id: string;
  /** Asks the Worker as a signed-in phone, and gives the answer with its status. */
  ask: <T>(method: string, path: string, body?: unknown) => Promise<{ status: number; body: T }>;
  state: () => Promise<CookState>;
}

function planFor({ dishes, eating, cooking, eatAfterMinutes }: Meal) {
  const serveAt = new Date(Date.parse(STARTS_AT) + eatAfterMinutes * MINUTE).toISOString();
  return {
    ...{ v: 1, date: STARTS_AT.slice(0, 10), kitchen: 'home', headCount: eating, cooks: cooking },
    courses: [{ id: 'main', name: 'Main', serveAt, dishes }],
  };
}

/** Recipes as files of the data repository, for those that are not among the invented ones. */
const asFiles = (made: Recipe[]): Record<string, string> =>
  Object.fromEntries(made.map((recipe) => [`recipes/${recipe.id}.json`, JSON.stringify(recipe)]));

export async function startMeal(meal: Meal, made: Recipe[] = []): Promise<Started> {
  await fakeGitHub({ ...inventedFiles(), ...dataFiles, ...asFiles(made) });
  await freshStore();
  const { token } = await signIn();
  const ask: Started['ask'] = async (method, path, body) => {
    const response = await call(method, path, { token, body });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as never };
  };
  const saved = await ask<SavedPlan>('POST', '/plans', { plan: planFor(meal) });
  expect(saved.status, JSON.stringify(saved.body)).toBe(201);
  const started = await ask<{ id: string }>('POST', '/cooks', {
    ...{ plan: saved.body.plan.id, mode: 'home' },
  });
  expect(started.status, JSON.stringify(started.body)).toBe(201);
  const { id } = started.body;
  return { id, ask, state: async () => (await ask<CookState>('GET', `/cooks/${id}/state`)).body };
}
