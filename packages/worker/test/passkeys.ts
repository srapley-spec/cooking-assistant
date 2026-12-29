/** Adding a passkey and signing in with one, through the real Worker. */
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/server';
import { expect } from 'vitest';
import { call, signIn } from './app.ts';
import { PretendPhone, type Oddity } from './authenticator.ts';

export async function signInAs(person: string, name = 'Test phone') {
  const device = await signIn(name);
  const said = await call('PUT', '/devices/me', { token: device.token, body: { person } });
  expect(said.status).toBe(204);
  return device;
}

export const askToAdd = (token: string, body: object = {}) =>
  call('POST', '/passkeys/options', { token, body });

export async function addOptions(token: string) {
  const response = await askToAdd(token);
  expect(response.status).toBe(200);
  return (await response.json<{ options: PublicKeyCredentialCreationOptionsJSON }>()).options;
}

export const sendNew = (token: string, response: object) =>
  call('POST', '/passkeys', { token, body: { response } });

export async function addPasskey(token: string, odd?: Oddity) {
  const phone = await PretendPhone.make();
  const response = await sendNew(token, await phone.create(await addOptions(token), odd));
  return { phone, response };
}

export async function signInQuestion(headers?: Record<string, string>) {
  const response = await call('POST', '/passkeys/sign-in/options', { ...(headers && { headers }) });
  expect(response.status).toBe(200);
  return (await response.json<{ options: PublicKeyCredentialRequestOptionsJSON }>()).options;
}

export const sendProof = (response: object, name = 'New iPad') =>
  call('POST', '/passkeys/sign-in', { body: { name, response } });

export const signInWith = async (phone: PretendPhone, odd?: Oddity) =>
  sendProof(await phone.get(await signInQuestion(), odd));
