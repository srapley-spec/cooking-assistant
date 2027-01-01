/** The six requests Home Assistant may make, and nothing else (docs/interfaces.md sections 4 and 5). */
import wording from '../config/wording.json';
import { unwrap } from '../live/outcome.ts';
import { activeCook, cookObject } from '../store/cooks.ts';
import type { Env } from '../env.ts';
import { ApiError } from './api-error.ts';
import { json, noContent } from './respond.ts';
import { route } from './route.ts';
import * as shapes from './shapes.ts';

/** The house only ever hears about a cook at home. */
async function homeCook(env: Env) {
  const cook = await activeCook(env);
  return cook?.mode === 'home' ? cookObject(env, cook.id) : null;
}

export const houseRoutes = [
  route({
    method: 'POST',
    path: '/ingest/readings',
    access: 'house',
    shape: shapes.readings,
    async handle({ env, body }) {
      const cook = await homeCook(env);
      if (!cook) throw new ApiError('conflict', 'No cook is active at home. Stop sending.');
      unwrap(await cook.houseReadings(body.readings));
      return noContent();
    },
  }),
  route({
    method: 'GET',
    path: '/ingest/status',
    access: 'house',
    handle: async ({ env }) => json({ active: (await homeCook(env)) !== null }),
  }),
  route({
    method: 'GET',
    path: '/speak/next',
    access: 'house',
    async handle({ env }) {
      const cook = await homeCook(env);
      const next = cook && unwrap(await cook.nextToSpeak());
      return next ? json(next) : noContent();
    },
  }),
  route({
    method: 'POST',
    path: '/speak/:alertId/spoken',
    access: 'house',
    async handle({ env, param }) {
      const cook = await homeCook(env);
      if (cook) unwrap(await cook.speakerSpoke(param('alertId'), wording.speakerName));
      return noContent();
    },
  }),
  route({
    method: 'POST',
    path: '/ovens/next',
    access: 'house',
    shape: shapes.ovensSaid,
    async handle({ env, body }) {
      const cook = await homeCook(env);
      if (!cook) throw new ApiError('conflict', 'No cook is active at home. Stop asking.');
      const order = unwrap(await cook.nextOvenOrder(body.ovens));
      return order ? json(order) : noContent();
    },
  }),
  route({
    method: 'POST',
    path: '/ovens/:orderId/result',
    access: 'house',
    shape: shapes.orderResult,
    async handle({ env, param, body }) {
      const cook = await homeCook(env);
      if (cook) unwrap(await cook.ovenAnswered(param('orderId'), body));
      return noContent();
    },
  }),
];
