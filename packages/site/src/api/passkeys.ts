/** Passkeys and signed-in devices, as the Worker keeps them (docs/interfaces.md section 2). */
import { valueOf } from '../platform/index.ts';
import type { Passkeys, PasskeyQuestion } from '../platform/passkeys.ts';

/** A request, already as somebody or as nobody. */
export type Ask = <T>(method: string, path: string, body?: object) => Promise<T>;

export interface Passkey {
  id: string;
  person: string;
  /** The device it was added on. */
  name: string;
  addedAt: string;
  lastUsedAt: string;
}

export interface SignedInDevice {
  id: string;
  name: string;
  person: string;
  lastUsedAt: string;
}

export interface Connector {
  id: string;
  person: string;
  /** The address the assistant gives for itself. */
  client: string;
  connectedAt: string;
}

export interface WaysIn {
  passkeys: Passkey[];
  needsProof: boolean;
  devices: SignedInDevice[];
  thisDevice: string;
  connectors: Connector[];
}

interface Question {
  options: PasskeyQuestion;
}

/** `ask` is as the device that is adding it. */
export async function addPasskey(ask: Ask, passkeys: Passkeys, code?: string): Promise<void> {
  const { options } = await ask<Question>('POST', '/passkeys/options', { ...(code && { code }) });
  await ask('POST', '/passkeys', { response: valueOf(await passkeys.create(options)) });
}

/** The new device's token. */
export async function signInWithPasskey(
  ask: Ask,
  passkeys: Passkeys,
  name: string,
): Promise<string> {
  const { options } = await ask<Question>('POST', '/passkeys/sign-in/options');
  const response = valueOf(await passkeys.use(options));
  return (await ask<{ token: string }>('POST', '/passkeys/sign-in', { name, response })).token;
}

export async function waysIn(ask: Ask): Promise<WaysIn> {
  const [passkeys, devices, connectors] = await Promise.all([
    ask<Pick<WaysIn, 'passkeys' | 'needsProof'>>('GET', '/passkeys'),
    ask<Pick<WaysIn, 'devices' | 'thisDevice'>>('GET', '/devices'),
    ask<Pick<WaysIn, 'connectors'>>('GET', '/connectors'),
  ]);
  return { ...passkeys, ...devices, ...connectors };
}

export type WayIn = 'passkeys' | 'devices' | 'connectors';

export const removeWayIn = (ask: Ask, kind: WayIn, id: string): Promise<void> =>
  ask('DELETE', `/${kind}/${encodeURIComponent(id)}`);
