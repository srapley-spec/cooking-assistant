/** Fills an empty server with an invented household, through the same requests the screens send. */
import type { CookRecord, CookState, RecordPreview, SavedPlan } from '@cooking-assistant/core';
import kitchen from '../../../tests/contracts/i2/kitchen-read.json' with { type: 'json' };
import people from '../../../tests/contracts/i2/people-save-with-heart.json' with { type: 'json' };
import heart from '../../../tests/contracts/i2/hearts-set.json' with { type: 'json' };
import capture from '../../../tests/contracts/i2/assistant-capture.json' with { type: 'json' };
import coming from '../../../tests/contracts/i2/plans-coming.json' with { type: 'json' };
import plan from '../../../tests/fixtures/plans/example-lunch-plan.json' with { type: 'json' };
import invented from '../invented.json' with { type: 'json' };
import { dayFromNow, eatenIn, onDay } from './dates.ts';
import type { Ask } from './requests.ts';

const NOTHING_PRIVATE = { notes: false, feedback: false, photos: [] };

async function planMeal(ask: Ask, eaten: typeof plan): Promise<string> {
  // The server gives a new plan its id.
  const meal = { ...eaten, id: undefined };
  const saved = await ask<SavedPlan>('POST', '/plans', { plan: meal });
  const who = { ...coming.request.body, revision: saved.revision };
  await ask('PUT', `/plans/${saved.plan.id}/coming`, who);
  return saved.plan.id;
}

/** All but the last few, which leaves the record some gaps to ask about. */
async function confirmSteps(ask: Ask, path: string): Promise<void> {
  const { steps } = await ask<CookState>('GET', `${path}/state`);
  for (const { id } of steps.slice(0, -invented.stepsNobodyConfirmed)) {
    await ask('POST', `${path}/steps/${encodeURIComponent(id)}`, { mark: 'done' });
  }
}

/** A meal cooked lately, and the record the household would have published of it. */
async function cookLastMeal(ask: Ask): Promise<CookRecord> {
  const planId = await planMeal(ask, onDay(plan, plan.date, dayFromNow(-invented.lastCookDaysAgo)));
  const { id } = await ask<{ id: string }>('POST', '/cooks', { plan: planId, mode: 'home' });
  const path = `/cooks/${encodeURIComponent(id)}`;
  await confirmSteps(ask, path);
  await ask('POST', `${path}/finish`, {});
  const { record, fingerprint } = await ask<RecordPreview>('GET', `${path}/record-preview`);
  await ask('POST', `${path}/publish`, { ...NOTHING_PRIVATE, fingerprint });
  return record;
}

/** A meal well under way, with everything that should be finished by now confirmed. */
async function cookNow(ask: Ask): Promise<void> {
  const planId = await planMeal(ask, eatenIn(plan, invented.eatInMinutes));
  const { id } = await ask<{ id: string }>('POST', '/cooks', { plan: planId, mode: 'home' });
  const path = `/cooks/${encodeURIComponent(id)}`;
  const { steps, now } = await ask<CookState>('GET', `${path}/state`);
  for (const step of steps.filter(({ end }) => Date.parse(end) <= Date.parse(now))) {
    await ask('POST', `${path}/steps/${encodeURIComponent(step.id)}`, { mark: 'done' });
  }
}

/** Answers with the record of the last meal, for the list of finished cooks. */
export async function moveIn(ask: Ask): Promise<CookRecord> {
  const { household } = people.request.body;
  await ask('PUT', '/private/people', { revision: 0, household });
  await ask('PUT', '/private/kitchen', { revision: 0, kitchen: kitchen.responses.ok.body.kitchen });
  const lastCook = await cookLastMeal(ask);
  await planMeal(ask, onDay(plan, plan.date, dayFromNow(invented.mealInDays)));
  await ask('POST', heart.request.path, heart.request.body);
  // Pasted text only: the server here cannot fetch a page from a link.
  await ask('POST', capture.request.path, { ...capture.request.body, context: {} });
  await cookNow(ask);
  return lastCook;
}
