/** One shopping list for several meals. One meal's own list is with its plan. */
import { shoppingForMeals } from '../meals/shopping.ts';
import { forgetSent, recordSent, setInHouse } from '../store/shopping.ts';
import { ApiError } from './api-error.ts';
import * as shapes from './private-shapes.ts';
import { json, noContent } from './respond.ts';
import { route } from './route.ts';

export const shoppingRoutes = [
  route({
    method: 'GET',
    path: '/shopping',
    access: 'device',
    async handle({ env, request }) {
      const asked = Object.fromEntries(new URL(request.url).searchParams);
      const { data } = shapes.whichMeals.safeParse(asked);
      if (!data) throw new ApiError('invalid', 'Say which meal, or from which day.');
      return json(await shoppingForMeals(env, data));
    },
  }),
  route({
    method: 'POST',
    path: '/shopping/sent',
    access: 'device',
    shape: shapes.sentShopping,
    async handle({ env, body }) {
      await recordSent(env, body.lines);
      return noContent();
    },
  }),
  route({
    method: 'PUT',
    path: '/shopping/:lineId',
    access: 'device',
    shape: shapes.markShopping,
    async handle({ env, param, body: { plans, mark } }) {
      const line = param('lineId');
      if (mark === 'undo-sent') await forgetSent(env, plans, line);
      else await setInHouse(env, plans, line, mark === 'have');
      return noContent();
    },
  }),
];
