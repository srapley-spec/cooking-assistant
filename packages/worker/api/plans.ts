import { createPlan, requirePlan, savePlan, setComing } from '../meals/plans.ts';
import { placeOfPlan } from '../meals/place.ts';
import { markPrep } from '../meals/prep.ts';
import { removeMeal } from '../meals/remove.ts';
import { shoppingFor } from '../meals/shopping.ts';
import { startPrepBlock } from '../meals/start.ts';
import { timelineOf } from '../meals/timeline.ts';
import { listPlans } from '../store/plans.ts';
import { setInHouse, undoInHouse } from '../store/shopping.ts';
import * as shapes from './private-shapes.ts';
import { refuseProblems } from './refuse.ts';
import { json, noContent } from './respond.ts';
import { route } from './route.ts';

export const planRoutes = [
  route({
    method: 'GET',
    path: '/plans',
    access: 'device',
    handle: async ({ env }) => json({ plans: await listPlans(env) }),
  }),
  route({
    method: 'POST',
    path: '/plans',
    access: 'device',
    shape: shapes.newPlan,
    handle: async ({ env, body }) => json(await createPlan(env, body.plan), 201),
  }),
  route({
    method: 'GET',
    path: '/plans/:id',
    access: 'device',
    handle: async ({ env, param }) => json(await requirePlan(env, param('id'))),
  }),
  route({
    method: 'PUT',
    path: '/plans/:id',
    access: 'device',
    shape: shapes.savePlan,
    async handle({ env, param, body }) {
      const { plan } = await requirePlan(env, param('id'));
      if (body.plan['id'] !== plan.id) {
        refuseProblems('The id cannot be changed.', [
          { path: 'id', message: 'does not match the address' },
        ]);
      }
      return json(await savePlan(env, body.plan, body.revision));
    },
  }),
  route({
    method: 'DELETE',
    path: '/plans/:id',
    access: 'device',
    async handle({ env, param }) {
      await removeMeal(env, param('id'));
      return noContent();
    },
  }),
  route({
    method: 'PUT',
    path: '/plans/:id/coming',
    access: 'device',
    shape: shapes.saveComing,
    handle: async ({ env, param, body }) => json(await setComing(env, param('id'), body)),
  }),
  route({
    method: 'GET',
    path: '/plans/:id/meal',
    access: 'device',
    handle: async ({ env, param }) => json(await placeOfPlan(env, param('id'))),
  }),
  route({
    method: 'GET',
    path: '/plans/:id/timeline',
    access: 'device',
    handle: async ({ env, param }) => json(await timelineOf(env, param('id'))),
  }),
  route({
    method: 'POST',
    path: '/plans/:id/steps/:stepId',
    access: 'device',
    shape: shapes.markPrep,
    async handle({ env, param, body, device }) {
      const { mark, by = device.person } = body;
      const marks = await markPrep(env, param('id'), { stepId: param('stepId'), mark, by });
      return json({ marks });
    },
  }),
  route({
    method: 'POST',
    path: '/plans/:id/prep/:blockId',
    access: 'device',
    shape: shapes.startPrep,
    async handle({ env, param, body }) {
      const blockId = param('blockId');
      return json({ cook: await startPrepBlock(env, param('id'), { blockId, ...body }) });
    },
  }),
  route({
    method: 'GET',
    path: '/plans/:id/shopping',
    access: 'device',
    handle: async ({ env, param }) => json(await shoppingFor(env, param('id'))),
  }),
  route({
    method: 'PUT',
    path: '/plans/:id/shopping/:lineId',
    access: 'device',
    shape: shapes.setHave,
    async handle({ env, param, body }) {
      const { plan } = await requirePlan(env, param('id'));
      const line = param('lineId');
      if (body.have) await setInHouse(env, [{ plan: plan.id, line }]);
      else await undoInHouse(env, [plan.id], line);
      return noContent();
    },
  }),
];
