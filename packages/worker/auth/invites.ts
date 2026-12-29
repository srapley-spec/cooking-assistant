/**
 * Invites: how somebody already signed in lets in one more device, without the household code.
 * A link is for a person to open. A number is for typing on a screen that cannot open a link.
 */
import { ApiError } from '../api/api-error.ts';
import { PEOPLE, SHARED } from '../api/shapes.ts';
import config from '../config/invites.json';
import type { Env } from '../env.ts';
import type { Device } from '../store/devices.ts';
import { keepInvite, takeInvite } from '../store/invites.ts';
import { limitedAttempt } from './attempts.ts';
import { randomDigits, randomToken } from './tokens.ts';

const MINUTE = 60_000;

export type InviteKind = keyof typeof config;

const SECRETS: Record<InviteKind, () => string> = {
  link: () => randomToken(),
  number: () => randomDigits(config.number.digits),
};

export async function invite(env: Env, by: Device, person: string, kind: InviteKind) {
  if (by.person === SHARED) {
    throw new ApiError('conflict', 'This device is shared. Invite from your own device.');
  }
  const secret = SECRETS[kind]();
  const until = Date.now() + config[kind].minutes * MINUTE;
  await keepInvite(env, secret, { person, kind, device: by.id, until });
  return { secret, expiresAt: new Date(until).toISOString() };
}

/** Whom the device now belongs to. Every refusal reads the same. */
export async function acceptInvite(env: Env, secret: string, address: string): Promise<string> {
  const person = await limitedAttempt(env, address, () => takeInvite(env, secret));
  if (person === null || !PEOPLE.includes(person)) {
    throw new ApiError('unauthorised', 'That invite has been used or is too old. Ask for another.');
  }
  return person;
}
