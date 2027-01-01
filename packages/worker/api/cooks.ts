import { seedFor } from '../live/seeds.ts';
import { placeOfCook } from '../meals/place.ts';
import { startOrJoin } from '../meals/start.ts';
import { tryToMarkWhatWasCooked } from '../cooks/first-time.ts';
import { publishCook } from '../cooks/publish.ts';
import { unwrap } from '../live/outcome.ts';
import {
  activeCook,
  cookExists,
  cookObject,
  cookStatus,
  deleteCook,
  isDeleted,
  restoreCook,
} from '../store/cooks.ts';
import { isPublished } from '../store/published-cooks.ts';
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
    async handle({ env, param, body }) {
      const id = param('id');
      // Another device may have deleted it. Ending it again must not mark anything as cooked.
      if (await isDeleted(env, id)) throw new ApiError('not-found', 'There is no such cook.');
      const cook = unwrap(await (await knownCook(env, id)).finish());
      // The cook is over whatever happens next, and can be published again if that fails.
      if (!cook.prepOnly) await tryToMarkWhatWasCooked(env, id);
      if (body.publish) await publishCook(env, id, body.publish);
      return json({ cook });
    },
  }),
  route({
    method: 'DELETE',
    path: '/cooks/:id',
    access: 'device',
    async handle({ env, param }) {
      const id = param('id');
      const cook = await knownCook(env, id);
      // Its public record would stay, and Home would still lead to it.
      if (await isPublished(env, id)) {
        throw new ApiError('conflict', 'This cook has a public record, so it cannot be deleted.');
      }
      // One still going is ended first, and nothing is marked as cooked: it is being thrown away.
      unwrap(await cook.finish());
      // False if it was deleted already, which is what was asked for.
      await deleteCook(env, id);
      return noContent();
    },
  }),
  route({
    method: 'POST',
    path: '/cooks/:id/restore',
    access: 'device',
    async handle({ env, param }) {
      const id = param('id');
      if (!(await cookExists(env, id))) throw new ApiError('not-found', 'There is no such cook.');
      if (!(await restoreCook(env, id))) {
        throw new ApiError('conflict', 'This cook was not deleted.');
      }
      // It comes back as if "Save it" had been pressed, so what was cooked in it is marked.
      if ((await cookStatus(env, id))?.status === 'finished') await tryToMarkWhatWasCooked(env, id);
      return noContent();
    },
  }),
];
