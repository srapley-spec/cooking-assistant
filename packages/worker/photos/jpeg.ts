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
    return Uint8Array.fromBase64(data);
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
  // Looking for the next marker byte is far quicker than reading a large photo byte by byte.
  let at = bytes.indexOf(MARKER, from);
  while (at !== -1 && at + 1 < bytes.length) {
    const next = bytes[at + 1] ?? 0;
    const isRestart = next >= 0xd0 && next <= 0xd7;
    if (next !== 0 && next !== MARKER && !isRestart) return at;
    at = bytes.indexOf(MARKER, at + 1);
  }
  throw notAJpeg();
}

interface Segment {
  kind: number;
  from: number;
  /** Where the next one starts. A scan's picture data belongs to it. */
  end: number;
  body: Uint8Array;
}

/** Any number of marker bytes may pad the space before a marker. */
function skipPadding(bytes: Uint8Array, at: number): number {
  let from = at;
  while (bytes[from] === MARKER && bytes[from + 1] === MARKER) from += 1;
  return from;
}

function segmentAt(bytes: Uint8Array, at: number): Segment {
  const from = skipPadding(bytes, at);
  const [marker, kind, high = 0, low = 0] = bytes.subarray(from, from + 4);
  if (marker !== MARKER || kind === undefined) throw notAJpeg();
  if (kind === END) return { kind, from, end: from + 2, body: new Uint8Array() };
  const length = (high << 8) | low;
  const after = from + 2 + length;
  if (length < 2 || after > bytes.length) throw notAJpeg();
  const end = kind === SCAN ? endOfScan(bytes, after) : after;
  return { kind, from, end, body: bytes.subarray(from + 4, after) };
}

function withoutMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes[0] !== MARKER || bytes[1] !== START) throw notAJpeg();
  const segments: Segment[] = [];
  let at = 2;
  while (segments.at(-1)?.kind !== END) {
    const segment = segmentAt(bytes, at);
    segments.push(segment);
    at = segment.end;
  }
  if (!segments.some(({ kind }) => kind === SCAN)) throw notAJpeg();
  const kept = segments.filter(({ kind, body }) => isKept(kind, body));
  return joined([bytes.subarray(0, 2), ...kept.map(({ from, end }) => bytes.subarray(from, end))]);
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
