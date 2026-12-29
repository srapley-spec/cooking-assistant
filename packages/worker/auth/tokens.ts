/** Random values and their hashes. Nothing here is ever logged. */

const TOKEN_BYTES = 32;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function randomToken(bytes = TOKEN_BYTES): string {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function hashBytes(value: string): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
}

export async function hash(value: string): Promise<string> {
  return toHex(await hashBytes(value));
}

/** Compares two secrets in time that does not depend on where they differ, or on their lengths. */
export async function sameSecret(given: string, expected: string): Promise<boolean> {
  const [left, right] = await Promise.all([hashBytes(given), hashBytes(expected)]);
  return crypto.subtle.timingSafeEqual(left, right);
}
