/**
 * A new passkey or invite is a way in that outlasts the device it was made on. So a device that
 * signed in a while ago, and may since have been picked up by somebody else, has to show again
 * that its person is there: with their passkey, or with the household code.
 */
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { ApiError } from '../api/api-error.ts';
import config from '../config/passkeys.json';
import type { Env } from '../env.ts';
import { signedInAt, type Device } from '../store/devices.ts';
import { checkHouseholdCode } from './household-code.ts';
import { personWithPasskey } from './passkeys.ts';

const MINUTE = 60_000;

export interface Shown {
  code?: string | undefined;
  /** An answer to the question for signing in. */
  proof?: AuthenticationResponseJSON | undefined;
}

export async function isFresh(env: Env, device: Device, now = Date.now()): Promise<boolean> {
  return now - (await signedInAt(env, device.id)) < config.freshSignInMinutes * MINUTE;
}

async function check(env: Env, device: Device, shown: Shown, address: string): Promise<void> {
  if (shown.proof) {
    if ((await personWithPasskey(env, shown.proof)) === device.person) return;
    throw new ApiError('unauthorised', 'That passkey is somebody else’s.');
  }
  if (shown.code === undefined) {
    throw new ApiError('conflict', 'Use your passkey or the household code first.');
  }
  await checkHouseholdCode(env, shown.code, address);
}

export async function requireFresh(
  env: Env,
  device: Device,
  shown: Shown,
  address: string,
): Promise<void> {
  if (await isFresh(env, device)) return;
  try {
    await check(env, device, shown, address);
  } catch (thrown) {
    // For a signed-in device, "unauthorised" means that it has been signed out.
    if (thrown instanceof ApiError && thrown.code === 'unauthorised') {
      throw new ApiError('invalid', thrown.message);
    }
    throw thrown;
  }
}
