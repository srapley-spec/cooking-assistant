import { callerAddress, checkHouseholdCode } from '../auth/household-code.ts';
import { activeCook, cookObject } from '../store/cooks.ts';
import { addDevice, listDevices, removeDevice, setPerson } from '../store/devices.ts';
import { faceOf, setFace } from '../store/faces.ts';
import { registerForPush } from '../store/push-registrations.ts';
import { ApiError } from './api-error.ts';
import { json, noContent } from './respond.ts';
import { route } from './route.ts';
import { chosenFace, PEOPLE, pushTarget, SHARED, signIn, whoUses } from './shapes.ts';

export const deviceRoutes = [
  route({
    method: 'POST',
    path: '/devices',
    access: 'code',
    shape: signIn,
    async handle({ request, env, body }) {
      await checkHouseholdCode(env, body.code, callerAddress(request));
      const { id, token } = await addDevice(env, body.name, SHARED);
      return json({ id, token, people: PEOPLE }, 201);
    },
  }),
  route({
    method: 'GET',
    path: '/devices',
    access: 'device',
    handle: async ({ env, device }) =>
      json({ devices: await listDevices(env), thisDevice: device.id }),
  }),
  route({
    method: 'GET',
    path: '/devices/me',
    access: 'device',
    async handle({ env, device }) {
      const face = await faceOf(env, device.person);
      return json({ ...device, people: PEOPLE, ...(face && { face }) });
    },
  }),
  route({
    method: 'PUT',
    path: '/devices/me',
    access: 'device',
    shape: whoUses,
    async handle({ env, device, body }) {
      await setPerson(env, device.id, body.person);
      return noContent();
    },
  }),
  route({
    method: 'PUT',
    path: '/devices/me/face',
    access: 'device',
    shape: chosenFace,
    async handle({ env, device, body }) {
      if (device.person === SHARED) {
        throw new ApiError('conflict', 'A shared device has no picture of its own.');
      }
      await setFace(env, device.person, body.face);
      return noContent();
    },
  }),
  route({
    method: 'DELETE',
    path: '/devices/:id',
    access: 'device',
    async handle({ env, param }) {
      const id = param('id');
      if (!(await removeDevice(env, id))) throw new ApiError('not-found', 'No such device.');
      const cook = await activeCook(env);
      if (cook) await cookObject(env, cook.id).signOut(id);
      return noContent();
    },
  }),
  route({
    method: 'POST',
    path: '/push/register',
    access: 'device',
    shape: pushTarget,
    async handle({ env, device, body }) {
      await registerForPush(env, device.id, body);
      return noContent();
    },
  }),
];
