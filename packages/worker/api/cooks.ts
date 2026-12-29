import { seedFor } from '../live/seeds.ts';
import { placeOfCook } from '../meals/place.ts';
import { startOrJoin } from '../meals/start.ts';
import { tryToMarkWhatWasCooked } from '../cooks/first-time.ts';
import { publishCook } from '../cooks/publish.ts';
import { unwrap } from '../live/outcome.ts';
import { activeCook, cookExists, cookObject } from '../store/cooks.ts';
import type { Env } from '../env.ts';
import { ApiError } from './api-error.ts';
import { json, noContent } from './respond.ts';
import { route } from './route.ts';
import * as shapes from './shapes.ts';

/** The object for a cook that exists. An address made up by a caller never creates one. */
export async function knownCook(env: Env, id: string) {
  if (!(await cookExists(env, id))) throw new ApiError('not-found', 'There is no such cook.');
  return cookObject(env, id);
}

export const cookRoutes = [
  route({
    method: 'POST',
    path: '/cooks',
    access: 'device',
    shape: shapes.newCook,
    async handle({ env, body }) {
      const seed = await seedFor(env, { ...body, now: new Date().toISOString() });
      return json({ id: await startOrJoin(env, seed) }, 201);
    },
  }),
  route({
    method: 'GET',
    path: '/cooks/active',
    access: 'device',
    async handle({ env }) {
      const cook = await activeCook(env);
      return cook ? json({ id: cook.id }) : noContent();
    },
  }),
  route({
    method: 'GET',
    path: '/cooks/active/alerts',
    access: 'device',
    async handle({ env }) {
      const cook = await activeCook(env);
      if (!cook) return noContent();
      return json(unwrap(await cookObject(env, cook.id).alerts()));
    },
  }),
  route({
    method: 'GET',
    path: '/cooks/:id/state',
    access: 'device',
    handle: async ({ env, param }) =>
      json(unwrap(await (await knownCook(env, param('id'))).state())),
  }),
  route({
    method: 'GET',
    path: '/cooks/:id/meal',
    access: 'device',
    handle: async ({ env, param }) => json(await placeOfCook(env, param('id'))),
  }),
  route({
    method: 'GET',
    path: '/cooks/:id/curves',
    access: 'device',
    handle: async ({ env, param }) =>
      json(unwrap(await (await knownCook(env, param('id'))).curves())),
  }),
  route({
    method: 'POST',
    path: '/cooks/:id/ticket',
    access: 'device',
    async handle({ env, param, device }) {
      const cook = await knownCook(env, param('id'));
      return json({ ticket: unwrap(await cook.issueTicket(device.id)) }, 201);
    },
  }),
  route({
    method: 'GET',
    path: '/cooks/:id/live',
    access: 'ticket',
    async handle({ request, env, param }) {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        throw new ApiError('invalid', 'This address is for a live connection.');
      }
      return (await knownCook(env, param('id'))).fetch(request);
    },
  }),
  route({
    method: 'POST',
    path: '/cooks/:id/finish',
    access: 'device',
    shape: shapes.finish,
    async handle({ env, param, body, device }) {
      const id = param('id');
      const cook = unwrap(await (await knownCook(env, id)).finish());
      // The cook is over whatever happens next, and can be published again if this fails.
      if (body.publish) await publishCook(env, id, body.publish, device.person);
      else if (!cook.prepOnly) await tryToMarkWhatWasCooked(env, id, device.person);
      return json({ cook });
    },
  }),
];
