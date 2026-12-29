/**
 * Adding a passkey is a way back in that outlasts the device it was added on. So a device that
 * signed in a while ago, and may since have been picked up by somebody else, needs the code again.
 */
import { ApiError } from '../api/api-error.ts';
import config from '../config/passkeys.json';
import type { Env } from '../env.ts';
import { signedInAt, type Device } from '../store/devices.ts';
import { checkHouseholdCode } from './household-code.ts';

const MINUTE = 60_000;

export async function isFresh(env: Env, device: Device, now = Date.now()): Promise<boolean> {
  return now - (await signedInAt(env, device.id)) < config.freshSignInMinutes * MINUTE;
}

export async function requireFresh(
  env: Env,
  device: Device,
  code: string | undefined,
  address: string,
): Promise<void> {
  if (await isFresh(env, device)) return;
  if (code === undefined) {
    throw new ApiError('conflict', 'Type the household code to add a passkey.');
  }
  try {
    await checkHouseholdCode(env, code, address);
  } catch (thrown) {
    // For a signed-in device, "unauthorised" means that it has been signed out.
    if (thrown instanceof ApiError && thrown.code === 'unauthorised') {
      throw new ApiError('invalid', thrown.message);
    }
    throw thrown;
  }
}
