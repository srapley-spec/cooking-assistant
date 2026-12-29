/**
 * Passkeys, which a browser and the app's own web view both have, so there is one version of this.
 * Where a device has none, nothing on a screen may offer them.
 */
import {
  platformAuthenticatorIsAvailable,
  startAuthentication,
  startRegistration,
  WebAuthnError,
} from '@simplewebauthn/browser';
import { failed, succeeded, type Outcome } from './types.ts';

/** What the Worker asks a passkey, and what the passkey answers. Neither is read by a screen. */
export type PasskeyQuestion = Record<string, unknown>;
export type PasskeyAnswer = object;

export interface Passkeys {
  /** Whether this device can check a face, a finger or a passcode for this site. */
  available(): Promise<boolean>;
  create(question: PasskeyQuestion): Promise<Outcome<PasskeyAnswer>>;
  use(question: PasskeyQuestion): Promise<Outcome<PasskeyAnswer>>;
}

type Options<Start extends (options: never) => unknown> = Parameters<Start>[0]['optionsJSON'];

const nameOf = (error: unknown) => (error instanceof Error ? error.name : '');

async function outcome(
  work: () => Promise<PasskeyAnswer>,
  stopped: string,
): Promise<Outcome<PasskeyAnswer>> {
  try {
    return succeeded(await work());
  } catch (error) {
    const known = error instanceof WebAuthnError ? error.code : undefined;
    if (known === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') {
      return failed('failed', 'This device already has your passkey.');
    }
    // One error for turning it down, running out of time and having no passkey: the standard hides
    // which, so that a site cannot find out.
    if (nameOf(error) === 'NotAllowedError') return failed('denied', stopped);
    return failed('failed', 'This device could not use a passkey. The household code still works.');
  }
}

export const browserPasskeys: Passkeys = {
  available: () => platformAuthenticatorIsAvailable().catch(() => false),
  create: (question) =>
    outcome(
      () =>
        startRegistration({
          optionsJSON: question as unknown as Options<typeof startRegistration>,
        }),
      'No passkey was added.',
    ),
  use: (question) =>
    outcome(
      () =>
        startAuthentication({
          optionsJSON: question as unknown as Options<typeof startAuthentication>,
        }),
      'No passkey was used. Try again, or type the household code.',
    ),
};
