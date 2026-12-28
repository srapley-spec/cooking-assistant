/** The signed token Apple asks for with every push. */
import type { Env } from '../../env.ts';

const encoder = new TextEncoder();
/** Apple refuses a token older than an hour, and one renewed more often than every 20 minutes. */
const RENEW_AFTER_SECONDS = 45 * 60;

let cached: { keyId: string; token: string; issuedAt: number } | undefined;

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function importKey(pem: string): Promise<CryptoKey> {
  const body = pem.replaceAll(/-----[^-]+-----|\s/g, '');
  const bytes = Uint8Array.from(atob(body), (character) => character.charCodeAt(0));
  const algorithm = { name: 'ECDSA', namedCurve: 'P-256' };
  return crypto.subtle.importKey('pkcs8', bytes, algorithm, false, ['sign']);
}

/** Null until Sam has entered the three Apple secrets. */
export async function apnsToken(env: Env, now = Date.now()): Promise<string | null> {
  const { APNS_KEY: key, APNS_KEY_ID: keyId, APNS_TEAM_ID: teamId } = env;
  if (!key || !keyId || !teamId) return null;
  const issuedAt = Math.floor(now / 1000);
  if (cached?.keyId === keyId && issuedAt - cached.issuedAt < RENEW_AFTER_SECONDS) {
    return cached.token;
  }
  const part = (value: object) => base64Url(encoder.encode(JSON.stringify(value)));
  const unsigned = `${part({ alg: 'ES256', kid: keyId })}.${part({ iss: teamId, iat: issuedAt })}`;
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    await importKey(key),
    encoder.encode(unsigned),
  );
  cached = { keyId, issuedAt, token: `${unsigned}.${base64Url(new Uint8Array(signature))}` };
  return cached.token;
}
