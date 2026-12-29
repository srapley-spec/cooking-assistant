/** Which pictures of the icon the repository keeps: tools/config/icon.json. */
import type { Appearance } from '../../packages/site/build/app-icon.ts';

export interface IconPicture {
  file: string;
  appearance: Appearance;
  /** Width and height, in pixels. */
  size: number;
}

export interface IconConfig {
  tokens: string;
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
