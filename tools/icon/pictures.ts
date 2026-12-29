/** Which pictures of the icon the repository keeps: tools/config/icon.json. */
import { inflateSync } from 'node:zlib';
import type { Appearance } from '../../packages/site/build/app-icon.ts';

export interface IconPicture {
  file: string;
  appearance: Appearance;
  /** Width and height, in pixels. */
  size: number;
}

export interface IconConfig {
  tokens: string;
  /** The share of a picture's width that stays empty on every side. */
  margin: number;
  pictures: IconPicture[];
}

const PNG_SIGNATURE = '89504e470d0a1a0a';
/** In a PNG's header: red, green and blue with nothing see-through, which Apple requires. */
const OPAQUE_COLOUR = 2;

export interface PngHeader {
  width: number;
  height: number;
  opaque: boolean;
}

export function pngHeader(bytes: Buffer): PngHeader {
  if (bytes.subarray(0, 8).toString('hex') !== PNG_SIGNATURE) throw new Error('Not a PNG');
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    opaque: bytes.readUInt8(25) === OPAQUE_COLOUR,
  };
}

const HEADER_END = 33;
const CHANNELS = 3;

/** The data chunks of a PNG, joined. */
function packed(bytes: Buffer): Buffer {
  const parts: Buffer[] = [];
  for (let at = HEADER_END; at < bytes.length;) {
    const length = bytes.readUInt32BE(at);
    if (bytes.toString('latin1', at + 4, at + 8) === 'IDAT') {
      parts.push(bytes.subarray(at + 8, at + 8 + length));
    }
    at += length + 12;
  }
  return Buffer.concat(parts);
}

/** Paeth's guess at a byte from the ones to its left, above, and above left. */
function guess(left: number, above: number, corner: number): number {
  const estimate = left + above - corner;
  const far = (value: number): number => Math.abs(estimate - value);
  if (far(left) <= far(above) && far(left) <= far(corner)) return left;
  return far(above) <= far(corner) ? above : corner;
}

/** What each of a PNG's five row filters adds back to a byte. */
const FILTERS: ((left: number, above: number, corner: number) => number)[] = [
  () => 0,
  (left) => left,
  (_, above) => above,
  (left, above) => (left + above) >> 1,
  guess,
];

function unfiltered(packedRow: Buffer, above: Buffer | undefined): Buffer {
  const restore = FILTERS[packedRow.readUInt8(0)];
  if (!restore) throw new Error('A PNG row has a filter that does not exist');
  const row = Buffer.from(packedRow.subarray(1));
  const before = (from: Buffer | undefined, x: number): number =>
    x >= CHANNELS ? (from?.readUInt8(x - CHANNELS) ?? 0) : 0;
  for (let x = 0; x < row.length; x += 1) {
    const add = restore(before(row, x), above?.readUInt8(x) ?? 0, before(above, x));
    row.writeUInt8((row.readUInt8(x) + add) & 0xff, x);
  }
  return row;
}

/** Every pixel of an opaque PNG, as rows of red, green and blue. */
export function pngRows(bytes: Buffer): Buffer[] {
  const { width, height, opaque } = pngHeader(bytes);
  if (!opaque) throw new Error('Only an opaque PNG can be read');
  const raw = inflateSync(packed(bytes));
  const stride = width * CHANNELS + 1;
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y += 1) {
    rows.push(unfiltered(raw.subarray(y * stride, (y + 1) * stride), rows.at(-1)));
  }
  return rows;
}

/** How many pixels of the band round the edge are not the colour of the corner. */
export function drawnInMargin(bytes: Buffer, margin: number): number {
  const rows = pngRows(bytes);
  const size = rows.length;
  const band = Math.floor(size * margin);
  const inBand = (at: number): boolean => at < band || at >= size - band;
  const ground = rows[0]?.subarray(0, CHANNELS);
  return rows
    .flatMap((row, y) =>
      Array.from(
        { length: size },
        (_, x) =>
          (inBand(x) || inBand(y)) &&
          !ground?.equals(row.subarray(x * CHANNELS, (x + 1) * CHANNELS)),
      ),
    )
    .filter(Boolean).length;
}
