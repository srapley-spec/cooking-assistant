import { getHousehold, saveHousehold } from '../store/household.ts';
import { measuredAtHome } from '../cooks/measured.ts';
import { getKitchen, saveKitchen } from '../store/kitchen.ts';
import * as shapes from './private-shapes.ts';
import { json } from './respond.ts';
import { route } from './route.ts';

export const householdRoutes = [
  route({
    method: 'GET',
    path: '/private/people',
    access: 'device',
    handle: async ({ env }) => json(await getHousehold(env)),
  }),
  route({
    method: 'PUT',
    path: '/private/people',
    access: 'device',
    shape: shapes.saveHousehold,
    handle: async ({ env, body }) => json(await saveHousehold(env, body.household, body.revision)),
  }),
  route({
    method: 'GET',
    path: '/private/kitchen',
    access: 'device',
    handle: async ({ env }) => json(await getKitchen(env)),
  }),
  route({
    method: 'GET',
    path: '/private/kitchen/measured',
    access: 'device',
    handle: async ({ env }) => json({ measured: await measuredAtHome(env) }),
  }),
  route({
    method: 'PUT',
    path: '/private/kitchen',
    access: 'device',
    shape: shapes.saveKitchen,
    handle: async ({ env, body }) => json(await saveKitchen(env, body.kitchen, body.revision)),
  }),
];
