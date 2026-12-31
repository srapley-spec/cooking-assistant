/** One shopping list for several meals. One meal's own list is with its plan. */
import type { z } from 'zod';
import { useCupboard } from '../meals/cupboard.ts';
import { useFrozen } from '../meals/use-frozen.ts';
import { shoppingForMeals } from '../meals/shopping.ts';
import { useSpare } from '../meals/spare.ts';
import {
  forgetSent,
  recordSent,
  setInHouse,
  setNotInCupboard,
  undoInHouse,
} from '../store/shopping.ts';
import { clearSpare } from '../store/spare-food.ts';
import type { Env } from '../env.ts';
import { ApiError } from './api-error.ts';
import * as shapes from './private-shapes.ts';
import { json, noContent } from './respond.ts';
import { route } from './route.ts';

type Mark = (
  env: Env,
  plans: readonly string[],
  line: string,
  checked?: readonly string[],
) => Promise<void>;

const onEach = (plans: readonly string[], line: string) => plans.map((plan) => ({ plan, line }));

const MARKS: Record<z.infer<typeof shapes.markShopping>['mark'], Mark> = {
  have: (env, plans, line) => setInHouse(env, onEach(plans, line)),
  'undo-have': undoInHouse,
  'undo-sent': forgetSent,
  'use-spare': useSpare,
  'use-cupboard': useCupboard,
  'not-in-cupboard': (env, plans, line) => setNotInCupboard(env, onEach(plans, line)),
};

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
    method: 'POST',
    path: '/shopping/bought',
    access: 'device',
    shape: shapes.boughtShopping,
    async handle({ env, body }) {
      await setInHouse(env, body.lines);
      return noContent();
    },
  }),
  route({
    method: 'DELETE',
    path: '/shopping/spare/:lineId',
    access: 'device',
    async handle({ env, param }) {
      await clearSpare(env, param('lineId'));
      return noContent();
    },
  }),
  route({
    method: 'PUT',
    path: '/shopping/:lineId/frozen',
    access: 'device',
    shape: shapes.useFrozenFor,
    async handle({ env, param, body }) {
      await useFrozen(env, param('lineId'), body);
      return noContent();
    },
  }),
  route({
    method: 'PUT',
    path: '/shopping/:lineId',
    access: 'device',
    shape: shapes.markShopping,
    async handle({ env, param, body: { plans, mark, checked } }) {
      await MARKS[mark](env, plans, param('lineId'), checked);
      return noContent();
    },
  }),
];
