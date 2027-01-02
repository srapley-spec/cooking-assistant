/** The cupboard, kept up to date. Every change answers with the whole of it as it is now. */
import { listedAs, type CupboardItem } from '@cooking-assistant/core';
import { keepCopyFresh } from '../data/copy.ts';
import { cupboardToKeep, listedCupboard } from '../data/cupboard.ts';
import type { Env } from '../env.ts';
import * as store from '../store/cupboard.ts';
import { ApiError } from './api-error.ts';
import * as shapes from './cupboard-shapes.ts';
import { json } from './respond.ts';
import { route } from './route.ts';

/** Whether it is a thing or a gap. Refuses what was never there. */
async function whatIs(env: Env, id: string): Promise<'item' | 'gap'> {
  await keepCopyFresh(env);
  const listed = listedAs(await listedCupboard(env), id);
  if (listed) return listed;
  const added = (await store.cupboardChanges(env)).find((one) => one.id === id);
  if (added?.item) return 'item';
  throw new ApiError('not-found', 'That is not in the cupboard list.');
}

/** What was left out comes as `undefined`, which is not written down. */
const asItem = (thing: object) => JSON.parse(JSON.stringify(thing)) as CupboardItem;

export const cupboardRoutes = [
  route({
    method: 'GET',
    path: '/private/cupboard',
    access: 'device',
    async handle({ env }) {
      await keepCopyFresh(env);
      return json(await cupboardToKeep(env));
    },
  }),
  route({
    method: 'POST',
    path: '/private/cupboard',
    access: 'device',
    shape: shapes.addToCupboard,
    async handle({ env, body }) {
      await keepCopyFresh(env);
      await store.addToCupboard(env, body.id, asItem(body.thing));
      return json(await cupboardToKeep(env), 201);
    },
  }),
  route({
    method: 'PUT',
    path: '/private/cupboard/:id',
    access: 'device',
    shape: shapes.changeInCupboard,
    async handle({ env, param, body }) {
      const id = param('id');
      if ((await whatIs(env, id)) === 'gap') {
        throw new ApiError('invalid', 'Nobody knows what that is. Add it by its name instead.');
      }
      const { revision, thing } = body;
      await store.changeInCupboard(env, id, { revision, item: asItem(thing) });
      return json(await cupboardToKeep(env));
    },
  }),
  route({
    method: 'PUT',
    path: '/private/cupboard/:id/gone',
    access: 'device',
    shape: shapes.leaveCupboard,
    async handle({ env, param, body }) {
      const id = param('id');
      await whatIs(env, id);
      await store.setGone(env, id, body.gone);
      return json(await cupboardToKeep(env));
    },
  }),
];
