import live from '../config/live.json';
import type { Env } from '../env.ts';

/**
 * The only request this app ever makes to the house. It carries nothing: no body, no query, no
 * headers of ours. The house then asks what is going on (docs/interfaces.md section 5).
 * Answers whether the house took it.
 */
export async function nudgeHouse(env: Env): Promise<boolean> {
  if (!env.HA_NUDGE_URL) return false;
  try {
    const response = await fetch(env.HA_NUDGE_URL, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(live.outboundTimeoutSeconds * 1000),
    });
    return response.ok;
  } catch {
    // The address is a secret, so nothing about the failure is logged but that it happened.
    console.warn('The house did not take the nudge');
    return false;
  }
}
