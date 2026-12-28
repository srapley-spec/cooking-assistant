/**
 * Checks that a photo is a JPEG and removes everything in it but the picture: where and when it
 * was taken, on what, and any second picture hidden after the first.
 */
import type { JpegImage } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';

const MARKER = 0xff;
const START = 0xd8;
const END = 0xd9;
const SCAN = 0xda;
const COMMENT = 0xfe;
/** JFIF, colour profile and Adobe's colour transform. The picture looks wrong without them. */
const NEEDED_APPS = new Set([0xe0, 0xe2, 0xee]);
const COLOUR_PROFILE = 'ICC_PROFILE\0';

const notAJpeg = () => new ApiError('invalid', 'That photo could not be read. Send it as a JPEG.');

function decode(data: string): Uint8Array {
  try {
    return Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
  } catch {
    throw notAJpeg();
  }
}

function isKept(kind: number, body: Uint8Array): boolean {
  if (kind === COMMENT) return false;
  if (kind < 0xe0 || kind > 0xef) return true;
  if (!NEEDED_APPS.has(kind)) return false;
  // Phones also use this one to list further pictures in the file.
  if (kind !== 0xe2) return true;
  return new TextDecoder('latin1').decode(body.subarray(0, 12)) === COLOUR_PROFILE;
}

/** Inside picture data, a marker byte followed by 0 or a restart number is still picture. */
function endOfScan(bytes: Uint8Array, from: number): number {
  for (let at = from; at + 1 < bytes.length; at += 1) {
    const next = bytes[at + 1] ?? 0;
    const isRestart = next >= 0xd0 && next <= 0xd7;
    if (bytes[at] === MARKER && next !== 0 && next !== MARKER && !isRestart) return at;
  }
  throw notAJpeg();
}

function withoutMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes[0] !== MARKER || bytes[1] !== START) throw notAJpeg();
  const kept = [bytes.subarray(0, 2)];
  let hasPicture = false;
  let at = 2;
  for (;;) {
    const kind = bytes[at + 1];
    if (bytes[at] !== MARKER || kind === undefined) throw notAJpeg();
    if (kind === MARKER) {
      at += 1;
      continue;
    }
    if (kind === END) {
      if (!hasPicture) throw notAJpeg();
      kept.push(bytes.subarray(at, at + 2));
      return joined(kept);
    }
    const length = ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0);
    const after = at + 2 + length;
    if (length < 2 || after > bytes.length) throw notAJpeg();
    const end = kind === SCAN ? endOfScan(bytes, after) : after;
    if (isKept(kind, bytes.subarray(at + 4, after))) kept.push(bytes.subarray(at, end));
    hasPicture ||= kind === SCAN;
    at = end;
  }
}

function joined(pieces: Uint8Array[]): Uint8Array {
  const whole = new Uint8Array(pieces.reduce((size, { length }) => size + length, 0));
  let at = 0;
  for (const piece of pieces) {
    whole.set(piece, at);
    at += piece.length;
  }
  return whole;
}

export const cleanPhoto = ({ data }: JpegImage): Uint8Array => withoutMetadata(decode(data));
