/** Decides whether a caller may use a route. The only place that does. */
import { ApiError } from '../api/api-error.ts';
import type { Access } from '../api/route.ts';
import type { Env } from '../env.ts';
import { findDevice, type Device } from '../store/devices.ts';
import { sameSecret } from './tokens.ts';

function bearerToken(request: Request): string | null {
  return /^Bearer ([^\s]+)$/i.exec(request.headers.get('Authorization') ?? '')?.[1] ?? null;
}

async function requireHouse(request: Request, env: Env): Promise<null> {
  const token = bearerToken(request);
  if (!env.HA_INGEST_SECRET) throw new ApiError('unavailable', 'The house is not set up yet.');
  if (!token || !(await sameSecret(token, env.HA_INGEST_SECRET))) {
    throw new ApiError('unauthorised', 'That secret is not right.');
  }
  return null;
}

async function requireDevice(request: Request, env: Env): Promise<Device> {
  const token = bearerToken(request);
  const device = token ? await findDevice(env, token) : null;
  if (!device) throw new ApiError('unauthorised', 'Sign in on this device first.');
  return device;
}

/** The device making the request, or null for the routes that are not used by one. */
export async function authorise(
  access: Access,
  request: Request,
  env: Env,
): Promise<Device | null> {
  switch (access) {
    case 'device':
      return requireDevice(request, env);
    case 'house':
      return requireHouse(request, env);
    case 'code':
    case 'passkey':
    case 'invite':
    case 'ticket':
      return null;
  }
}
