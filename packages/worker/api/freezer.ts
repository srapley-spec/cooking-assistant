import { freezerContents } from '../meals/frozen.ts';
import { addFrozen, changeFrozen, setGone } from '../store/freezer.ts';
import * as shapes from './freezer-shapes.ts';
import { json, noContent } from './respond.ts';
import { route } from './route.ts';

export const freezerRoutes = [
  route({
    method: 'GET',
    path: '/private/freezer',
    access: 'device',
    handle: async ({ env }) => json(await freezerContents(env)),
  }),
  route({
    method: 'POST',
    path: '/private/freezer',
    access: 'device',
    shape: shapes.addToFreezer,
    async handle({ env, body }) {
      await addFrozen(env, body.things);
      return json(await freezerContents(env), 201);
    },
  }),
  route({
    method: 'PUT',
    path: '/private/freezer/:id',
    access: 'device',
    shape: shapes.changeInFreezer,
    handle: async ({ env, param, body }) => json(await changeFrozen(env, param('id'), body)),
  }),
  route({
    method: 'PUT',
    path: '/private/freezer/:id/gone',
    access: 'device',
    shape: shapes.leaveFreezer,
    async handle({ env, param, body }) {
      await setGone(env, param('id'), body.gone);
      return noContent();
    },
  }),
];
