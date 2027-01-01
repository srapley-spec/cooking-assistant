/** Every way a person changes a running cook. Each answers with the whole new state. */
import type { CookState } from '@cooking-assistant/core';
import type * as z from 'zod';
import type { CookObject } from '../live/cook-object.ts';
import { unwrap, type Outcome } from '../live/outcome.ts';
import { knownCook } from './cooks.ts';
import { json, noContent } from './respond.ts';
import { route, type Call } from './route.ts';
import * as shapes from './shapes.ts';

type Cook = DurableObjectStub<CookObject>;

function changeRoute<Shape extends z.ZodType>(
  method: 'POST' | 'PUT',
  path: string,
  shape: Shape | undefined,
  change: (cook: Cook, call: Call<z.infer<Shape>>) => Promise<Outcome<CookState>>,
) {
  return route<Shape>({
    method,
    path: `/cooks/:id${path}`,
    access: 'device',
    ...(shape && { shape }),
    handle: async (call) =>
      json(unwrap(await change(await knownCook(call.env, call.param('id')), call))),
  });
}

export const cookChangeRoutes = [
  changeRoute('POST', '/steps/:stepId', shapes.mark, (cook, { param, body, device }) =>
    cook.mark({
      ...body,
      stepId: param('stepId'),
      by: body.by ?? device.person,
      actor: 'person',
    }),
  ),
  changeRoute('POST', '/steps/:stepId/start', shapes.startStep, (cook, { param, body }) =>
    cook.startStep({ stepId: param('stepId'), start: body.start }),
  ),
  changeRoute('POST', '/shift', shapes.shift, async (cook, { body }) => {
    const shifted = await cook.shift({ minutes: body.minutes, actor: 'person' });
    return shifted.ok ? { ok: true, value: shifted.value.state } : shifted;
  }),
  changeRoute('POST', '/timers', shapes.timer, async (cook, { body }) => {
    const added = await cook.addTimer({ ...body, actor: 'person' });
    return added.ok ? { ok: true, value: added.value.state } : added;
  }),
  changeRoute('PUT', '/timers/:timerId', shapes.timerChange, (cook, { param, body }) =>
    cook.changeTimer({ timerId: param('timerId'), minutes: body.minutes, actor: 'person' }),
  ),
  changeRoute('POST', '/readings', shapes.typedReading, (cook, { body }) =>
    cook.typedReading(body.probe, body.value),
  ),
  changeRoute('PUT', '/probes/:number', shapes.probeChoice, (cook, { param, body }) =>
    cook.setProbe({ number: Number(param('number')), ...body }),
  ),
  // A signed-in device only. The voice assistant has no tool for this (D723).
  changeRoute('POST', '/ovens/:oven', shapes.ovenRequest, (cook, { param, body }) =>
    cook.orderOven(param('oven'), body),
  ),
  changeRoute('POST', '/speaker', shapes.speaker, (cook, { body }) => cook.setSpeaker(body.on)),
  changeRoute('POST', '/confirm/:changeId', undefined, (cook, { param }) =>
    cook.settleChange(param('changeId'), 'confirm'),
  ),
  changeRoute('POST', '/undo/:changeId', undefined, (cook, { param }) =>
    cook.settleChange(param('changeId'), 'undo'),
  ),
  route({
    method: 'POST',
    path: '/cooks/:id/spoken',
    access: 'device',
    shape: shapes.spoken,
    async handle({ env, param, body, device }) {
      const cook = await knownCook(env, param('id'));
      unwrap(await cook.deviceSpoke(body.alertId, device.name));
      return noContent();
    },
  }),
];
