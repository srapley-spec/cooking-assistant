/** A pretend phone with passkeys in it, which answers as the standard says a real one does. */
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import { ORIGIN } from './app.ts';

/** What the phone says about the person and the key, one bit each. */
const PRESENT = 0x01;
const VERIFIED = 0x04;
const HOLDS_KEY = 0x40;
const BYTES = 32;

const utf8 = (text: string) => new TextEncoder().encode(text);
const sha256 = async (bytes: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
const join = (...parts: (Uint8Array | number[])[]) =>
  new Uint8Array(parts.flatMap((part) => [...part]));
const number = (value: number, bytes: number) =>
  Array.from({ length: bytes }, (_, index) => (value >>> (8 * (bytes - 1 - index))) & 0xff);

/** A signature as two numbers in the older format that passkeys use. */
function der(signature: Uint8Array): Uint8Array<ArrayBuffer> {
  const integer = (bytes: Uint8Array) => {
    const from = bytes.findIndex((byte) => byte !== 0);
    const short = [...bytes.slice(from)];
    const value = (short[0] ?? 0) > 0x7f ? [0, ...short] : short;
    return [0x02, value.length, ...value];
  };
  const body = [...integer(signature.slice(0, BYTES)), ...integer(signature.slice(BYTES))];
  return join([0x30, body.length], body);
}

/** What a dishonest or broken phone, or page, would do differently. */
export interface Oddity {
  origin?: string;
  siteId?: string;
  challenge?: string;
  /** False if nobody proved who they were with a face, a finger or a passcode. */
  verified?: boolean;
  counter?: number;
}

export class PretendPhone {
  readonly id = isoBase64URL.fromBuffer(crypto.getRandomValues(new Uint8Array(BYTES)));
  private readonly keys: CryptoKeyPair;

  private constructor(keys: CryptoKeyPair) {
    this.keys = keys;
  }

  static async make(): Promise<PretendPhone> {
    const kind = { name: 'ECDSA', namedCurve: 'P-256' };
    return new PretendPhone(
      (await crypto.subtle.generateKey(kind, true, ['sign', 'verify'])) as CryptoKeyPair,
    );
  }

  private clientData(type: string, asked: string, odd: Oddity) {
    const { challenge = asked, origin = ORIGIN } = odd;
    return utf8(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  }

  private async about(siteId: string, odd: Oddity, more = 0) {
    const verified = odd.verified === false ? 0 : VERIFIED;
    const site = await sha256(utf8(odd.siteId ?? siteId));
    return join(site, [PRESENT | verified | more], number(odd.counter ?? 0, 4));
  }

  async create(
    options: PublicKeyCredentialCreationOptionsJSON,
    odd: Oddity = {},
  ): Promise<RegistrationResponseJSON> {
    const raw = new Uint8Array(
      (await crypto.subtle.exportKey('raw', this.keys.publicKey)) as ArrayBuffer,
    );
    const [x, y] = [raw.slice(1, 1 + BYTES), raw.slice(1 + BYTES)];
    // The key as a CBOR map: an elliptic curve key, for ES256, on P-256, at x and y.
    const key = join([0xa5, 1, 2, 3, 0x26, 0x20, 1, 0x21, 0x58, BYTES], x, [0x22, 0x58, BYTES], y);
    const id = isoBase64URL.toBuffer(this.id);
    const about = await this.about(options.rp.id ?? '', odd, HOLDS_KEY);
    const data = join(about, new Uint8Array(16), number(id.length, 2), id, key);
    // { fmt: "none", attStmt: {}, authData: data }, in CBOR.
    const attestation = join(
      [0xa3, 0x63, ...utf8('fmt'), 0x64, ...utf8('none'), 0x67, ...utf8('attStmt'), 0xa0],
      [0x68, ...utf8('authData'), 0x59, ...number(data.length, 2)],
      data,
    );
    const clientData = this.clientData('webauthn.create', options.challenge, odd);
    return {
      ...{ id: this.id, rawId: this.id, type: 'public-key', clientExtensionResults: {} },
      response: {
        clientDataJSON: isoBase64URL.fromBuffer(clientData),
        attestationObject: isoBase64URL.fromBuffer(attestation),
      },
    };
  }

  async get(
    options: PublicKeyCredentialRequestOptionsJSON,
    odd: Oddity = {},
  ): Promise<AuthenticationResponseJSON> {
    const clientData = this.clientData('webauthn.get', options.challenge, odd);
    const about = await this.about(options.rpId ?? '', odd);
    const signed = await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      this.keys.privateKey,
      join(about, await sha256(clientData)),
    );
    return {
      ...{ id: this.id, rawId: this.id, type: 'public-key', clientExtensionResults: {} },
      response: {
        clientDataJSON: isoBase64URL.fromBuffer(clientData),
        authenticatorData: isoBase64URL.fromBuffer(about),
        signature: isoBase64URL.fromBuffer(der(new Uint8Array(signed))),
      },
    };
  }
}
