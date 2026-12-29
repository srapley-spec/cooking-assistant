/** Passkeys and signed-in devices, as the Worker keeps them (docs/interfaces.md section 2). */
import type { Face } from '@cooking-assistant/core';
import { valueOf } from '../platform/index.ts';
import type { PasskeyAnswer, Passkeys, PasskeyQuestion } from '../platform/passkeys.ts';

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
  /** Whose this device is, and everyone it could be. */
  person: string;
  people: string[];
  /** The picture that person chose, if they have. */
  face?: Face;
}

interface Question {
  options: PasskeyQuestion;
}

/** What shows that the device's person is there, when it signed in a while ago. */
export interface Shown {
  code?: string;
  proof?: PasskeyAnswer;
}

/** A device let in, and whose it is. */
export interface LetIn {
  token: string;
  person: string;
}

/** `ask` is as the device that is adding it. */
export async function addPasskey(ask: Ask, passkeys: Passkeys, shown: Shown = {}): Promise<void> {
  const { options } = await ask<Question>('POST', '/passkeys/options', shown);
  await ask('POST', '/passkeys', { response: valueOf(await passkeys.create(options)) });
}

export async function answerWithPasskey(ask: Ask, passkeys: Passkeys): Promise<PasskeyAnswer> {
  const { options } = await ask<Question>('POST', '/passkeys/sign-in/options');
  return valueOf(await passkeys.use(options));
}

export async function signInWithPasskey(
  ask: Ask,
  passkeys: Passkeys,
  name: string,
): Promise<LetIn> {
  const response = await answerWithPasskey(ask, passkeys);
  return ask('POST', '/passkeys/sign-in', { name, response });
}

export async function waysIn(ask: Ask): Promise<WaysIn> {
  const [passkeys, devices, connectors, { person, people, face }] = await Promise.all([
    ask<Pick<WaysIn, 'passkeys' | 'needsProof'>>('GET', '/passkeys'),
    ask<Pick<WaysIn, 'devices' | 'thisDevice'>>('GET', '/devices'),
    ask<Pick<WaysIn, 'connectors'>>('GET', '/connectors'),
    ask<Pick<WaysIn, 'person' | 'people' | 'face'>>('GET', '/devices/me'),
  ]);
  return { ...passkeys, ...devices, ...connectors, person, people, ...(face && { face }) };
}

/** Gives this device's person their picture, on every device of theirs. */
export const chooseFace = (ask: Ask, face: Face): Promise<void> =>
  ask('PUT', '/devices/me/face', { face });

export type WayIn = 'passkeys' | 'devices' | 'connectors';

export const removeWayIn = (ask: Ask, kind: WayIn, id: string): Promise<void> =>
  ask('DELETE', `/${kind}/${encodeURIComponent(id)}`);
