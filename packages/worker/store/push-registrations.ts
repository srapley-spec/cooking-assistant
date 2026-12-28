import type { Env } from '../env.ts';

export type PushEnvironment = 'sandbox' | 'production';
export interface PushTarget {
  deviceToken: string;
  environment: PushEnvironment;
}

export async function registerForPush(env: Env, deviceId: string, target: PushTarget) {
  await env.DB.batch([
    // A phone that signed in again keeps its Apple token but is a new device here.
    env.DB.prepare('DELETE FROM push_registrations WHERE device_token = ? OR device_id = ?').bind(
      target.deviceToken,
      deviceId,
    ),
    env.DB.prepare(
      `INSERT INTO push_registrations (device_id, device_token, environment, updated_at)
       VALUES (?, ?, ?, ?)`,
    ).bind(deviceId, target.deviceToken, target.environment, Date.now()),
  ]);
}

export async function pushTargets(env: Env): Promise<PushTarget[]> {
  const { results } = await env.DB.prepare(
    'SELECT device_token AS deviceToken, environment FROM push_registrations',
  ).all<PushTarget>();
  return results;
}

export async function forgetPushTarget(env: Env, deviceToken: string) {
  await env.DB.prepare('DELETE FROM push_registrations WHERE device_token = ?')
    .bind(deviceToken)
    .run();
}
