/**
 * Passkeys: signing in with Face ID or Touch ID. The only place that asks for one or checks one.
 * The rules of the standard are the library's; what this adds is who may add one, and that each
 * question is answered once.
 */
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { decodeClientDataJSON, isoBase64URL } from '@simplewebauthn/server/helpers';
import { ApiError } from '../api/api-error.ts';
import { PEOPLE, SHARED } from '../api/shapes.ts';
import config from '../config/passkeys.json';
import type { Env } from '../env.ts';
import type { Device } from '../store/devices.ts';
import { keepChallenge, takeChallenge, type Asked } from '../store/passkey-challenges.ts';
import { addPasskey, credentialsOf, findPasskey, passkeyUsed } from '../store/passkeys.ts';
import { hashBytes } from './tokens.ts';

const MINUTE = 60_000;
/** Somebody signing in, who has yet to say which. */
const NOBODY = { device: null, person: null };

/** A passkey belongs to one address for ever, so it comes from the settings, never a request. */
function site(env: Env): { origin: string; id: string } {
  if (!env.PUBLIC_ORIGIN) throw new ApiError('unavailable', 'Passkeys are not set up yet.');
  const { origin, hostname } = new URL(env.PUBLIC_ORIGIN);
  return { origin, id: hostname };
}

async function ask(env: Env, challenge: string, asked: Asked): Promise<void> {
  const until = Date.now() + config.challengeMinutes * MINUTE;
  const limits = config.openChallenges;
  if (!(await keepChallenge(env, challenge, asked, { until, limits }))) {
    throw new ApiError('rate-limited', 'Too many tries. Wait a few minutes and try again.');
  }
}

/** The question this answers, if it is still open and was put to this device and person. It then closes. */
async function answered(
  env: Env,
  clientData: string,
  by: Omit<Asked, 'address'>,
): Promise<string | null> {
  let challenge: string;
  try {
    ({ challenge } = decodeClientDataJSON(clientData));
  } catch {
    return null;
  }
  if (typeof challenge !== 'string') return null;
  return (await takeChallenge(env, challenge, by)) ? challenge : null;
}

/** The library throws for an answer that is wrong, and a wrong answer is not a fault here. */
const orNull = <T>(work: Promise<T>): Promise<T | null> => work.catch(() => null);

/** The same for a person each time, so a new passkey takes the place of a removed one in a keychain. */
const handleOf = (person: string, siteId: string) => hashBytes(`${siteId}/${person}`);

export async function newPasskeyOptions(env: Env, { id, person }: Device, address: string) {
  const { id: rpID } = site(env);
  if (person === SHARED) {
    throw new ApiError('conflict', 'This device is shared. Add your passkey on your own device.');
  }
  const mine = await credentialsOf(env, person);
  const options = await generateRegistrationOptions({
    rpName: config.siteName,
    rpID,
    userName: person,
    userDisplayName: person,
    userID: await handleOf(person, rpID),
    excludeCredentials: mine.map((credential) => ({ id: credential })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
  await ask(env, options.challenge, { device: id, person, address });
  return options;
}

export async function keepNewPasskey(
  env: Env,
  { id: device, person, name }: Device,
  response: RegistrationResponseJSON,
): Promise<string> {
  const { origin, id } = site(env);
  const challenge = await answered(env, response.response.clientDataJSON, { device, person });
  const checked =
    challenge === null || person === SHARED
      ? null
      : await orNull(
          verifyRegistrationResponse({
            response,
            expectedChallenge: challenge,
            expectedOrigin: origin,
            expectedRPID: id,
            requireUserVerification: true,
          }),
        );
  if (!checked?.verified) {
    throw new ApiError('invalid', 'That passkey could not be added. Try again.');
  }
  const { credential } = checked.registrationInfo;
  const added = await addPasskey(env, {
    credentialId: credential.id,
    publicKey: isoBase64URL.fromBuffer(credential.publicKey),
    counter: credential.counter,
    person,
    name,
  });
  if (added === null) throw new ApiError('conflict', 'That passkey is already here.');
  return added;
}

/** Names no passkeys, so it tells a stranger nothing. The device offers the ones it has. */
export async function signInOptions(env: Env, address: string) {
  const options = await generateAuthenticationOptions({
    rpID: site(env).id,
    userVerification: 'required',
  });
  await ask(env, options.challenge, { ...NOBODY, address });
  return options;
}

/** Whose passkey it is. Every refusal reads the same. */
export async function personWithPasskey(
  env: Env,
  response: AuthenticationResponseJSON,
): Promise<string> {
  const { origin, id } = site(env);
  const challenge = await answered(env, response.response.clientDataJSON, NOBODY);
  const passkey = await findPasskey(env, response.id);
  const refused = new ApiError('unauthorised', 'That passkey does not open this app.');
  if (challenge === null || !passkey || !PEOPLE.includes(passkey.person)) throw refused;
  const checked = await orNull(
    verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: id,
      requireUserVerification: true,
      credential: {
        id: passkey.credentialId,
        publicKey: isoBase64URL.toBuffer(passkey.publicKey),
        counter: passkey.counter,
      },
    }),
  );
  if (!checked?.verified) throw refused;
  await passkeyUsed(env, passkey.id, checked.authenticationInfo.newCounter);
  return passkey.person;
}
