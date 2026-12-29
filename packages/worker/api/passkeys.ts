import { isFresh, requireFresh } from '../auth/fresh-sign-in.ts';
import { callerAddress } from '../auth/household-code.ts';
import {
  keepNewPasskey,
  newPasskeyOptions,
  personWithPasskey,
  signInOptions,
} from '../auth/passkeys.ts';
import { addDevice } from '../store/devices.ts';
import { listPasskeys, removePasskey } from '../store/passkeys.ts';
import { ApiError } from './api-error.ts';
import { newPasskey, passkeyProof, passkeySignIn } from './passkey-shapes.ts';
import { json, noContent } from './respond.ts';
import { route } from './route.ts';

export const passkeyRoutes = [
  route({
    method: 'POST',
    path: '/passkeys/sign-in/options',
    access: 'passkey',
    handle: async ({ request, env }) =>
      json({ options: await signInOptions(env, callerAddress(request)) }),
  }),
  route({
    method: 'POST',
    path: '/passkeys/sign-in',
    access: 'passkey',
    shape: passkeySignIn,
    async handle({ env, body }) {
      const person = await personWithPasskey(env, body.response);
      return json({ ...(await addDevice(env, body.name, person)), person }, 201);
    },
  }),
  route({
    method: 'GET',
    path: '/passkeys',
    access: 'device',
    handle: async ({ env, device }) =>
      json({ passkeys: await listPasskeys(env), addNeedsCode: !(await isFresh(env, device)) }),
  }),
  route({
    method: 'POST',
    path: '/passkeys/options',
    access: 'device',
    shape: passkeyProof,
    async handle({ request, env, device, body }) {
      const address = callerAddress(request);
      await requireFresh(env, device, body.code, address);
      return json({ options: await newPasskeyOptions(env, device, address) });
    },
  }),
  route({
    method: 'POST',
    path: '/passkeys',
    access: 'device',
    shape: newPasskey,
    handle: async ({ env, device, body }) =>
      json({ id: await keepNewPasskey(env, device, body.response) }, 201),
  }),
  route({
    method: 'DELETE',
    path: '/passkeys/:id',
    access: 'device',
    async handle({ env, param }) {
      if (!(await removePasskey(env, param('id')))) {
        throw new ApiError('not-found', 'No such passkey.');
      }
      return noContent();
    },
  }),
];
