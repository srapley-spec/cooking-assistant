import { requireFresh } from '../auth/fresh-sign-in.ts';
import { callerAddress } from '../auth/household-code.ts';
import { acceptInvite, invite } from '../auth/invites.ts';
import { addDevice } from '../store/devices.ts';
import * as shapes from './invite-shapes.ts';
import { json } from './respond.ts';
import { route } from './route.ts';

export const inviteRoutes = [
  route({
    method: 'POST',
    path: '/invites',
    access: 'device',
    shape: shapes.newInvite,
    async handle({ request, env, device, body }) {
      await requireFresh(env, device, body, callerAddress(request));
      return json(await invite(env, device, body.person, body.kind), 201);
    },
  }),
  route({
    method: 'POST',
    path: '/invites/accept',
    access: 'invite',
    shape: shapes.acceptInvite,
    async handle({ request, env, body }) {
      const person = await acceptInvite(env, body.secret, callerAddress(request));
      return json({ ...(await addDevice(env, body.name, person)), person }, 201);
    },
  }),
];
