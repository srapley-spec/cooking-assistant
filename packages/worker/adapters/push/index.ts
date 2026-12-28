/** Sends to every registered phone and iPad through Apple's push service. */
import live from '../../config/live.json';
import type { Env } from '../../env.ts';
import { forgetPushTarget, pushTargets, type PushTarget } from '../../store/push-registrations.ts';
import { apnsToken } from './apns-token.ts';
import type { PushMessage } from './payload.ts';

const HOSTS = {
  production: 'https://api.push.apple.com',
  sandbox: 'https://api.sandbox.push.apple.com',
} as const;

const GONE = 410;
/** Apple's words for a device token that will never work again. */
const DEAD_TOKEN = ['BadDeviceToken', 'Unregistered', 'DeviceTokenNotForTopic'];

async function sendOne(env: Env, token: string, target: PushTarget, message: PushMessage) {
  const response = await fetch(`${HOSTS[target.environment]}/3/device/${target.deviceToken}`, {
    method: 'POST',
    headers: {
      ...message.headers,
      authorization: `bearer ${token}`,
      'apns-topic': env.APNS_TOPIC ?? '',
      'apns-expiration': '0',
    },
    body: JSON.stringify(message.payload),
    signal: AbortSignal.timeout(live.outboundTimeoutSeconds * 1000),
  });
  if (response.ok) return;
  const { reason = 'unknown' } = await response.json<{ reason?: string }>().catch(() => ({
    reason: undefined,
  }));
  console.warn('Apple refused a push', response.status, reason);
  if (response.status === GONE || DEAD_TOKEN.includes(reason)) {
    await forgetPushTarget(env, target.deviceToken);
  }
}

/** One phone failing never stops the others, and a failure here never fails the cook. */
export async function pushToAll(env: Env, message: PushMessage): Promise<void> {
  const token = await apnsToken(env);
  if (!token || !env.APNS_TOPIC) return;
  const targets = await pushTargets(env);
  const results = await Promise.allSettled(
    targets.map((target) => sendOne(env, token, target, message)),
  );
  const failed = results.filter(({ status }) => status === 'rejected').length;
  if (failed > 0) console.warn('Pushes that did not reach Apple', failed);
}
