/** Fills an empty server with an invented household, through the same requests the screens send. */
import type { SavedPlan } from '@cooking-assistant/core';
import kitchen from '../../../tests/contracts/i2/kitchen-read.json' with { type: 'json' };
import people from '../../../tests/contracts/i2/people-read.json' with { type: 'json' };
import heart from '../../../tests/contracts/i2/hearts-set.json' with { type: 'json' };
import capture from '../../../tests/contracts/i2/assistant-capture.json' with { type: 'json' };
import coming from '../../../tests/contracts/i2/plans-coming.json' with { type: 'json' };
import plan from '../../../tests/fixtures/plans/example-lunch-plan.json' with { type: 'json' };
import invented from '../invented.json' with { type: 'json' };
import { dayFromNow, onDay } from './dates.ts';
import type { Ask } from './requests.ts';

/** The Worker's own name for a cook that needs no plan. */
const EXAMPLE_COOK = { plan: 'example', mode: 'home' };

async function planMeal(ask: Ask): Promise<void> {
  // The server gives a new plan its id.
  const meal = { ...onDay(plan, plan.date, dayFromNow(invented.mealInDays)), id: undefined };
  const saved = await ask<SavedPlan>('POST', '/plans', { plan: meal });
  const who = { ...coming.request.body, revision: saved.revision };
  await ask('PUT', `/plans/${saved.plan.id}/coming`, who);
}

export async function moveIn(ask: Ask): Promise<void> {
  const { household } = people.responses.ok.body;
  await ask('PUT', '/private/people', { revision: 0, household });
  await ask('PUT', '/private/kitchen', { revision: 0, kitchen: kitchen.responses.ok.body.kitchen });
  await planMeal(ask);
  await ask('POST', heart.request.path, heart.request.body);
  // Pasted text only: the server here cannot fetch a page from a link.
  await ask('POST', capture.request.path, { ...capture.request.body, context: {} });
  await ask('POST', '/cooks', EXAMPLE_COOK);
}
