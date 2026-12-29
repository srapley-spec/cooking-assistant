import type { JpegImage } from '@cooking-assistant/core';
import limits from '../config/photos.json';

/** Base64 writes three bytes as four letters. */
const LETTERS_PER_BYTE = 4 / 3;

const encode = (canvas: HTMLCanvasElement, quality: number): string =>
  canvas.toDataURL('image/jpeg', quality).split(',')[1] ?? '';

/** The photo as a file again. */
export const toFile = ({ type, data }: JpegImage, name: string): File =>
  new File([Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))], name, { type });

/** The size it is drawn at: no longer than the limit on either side, and never enlarged. */
export function fitWithin(width: number, height: number, longest: number) {
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/**
 * A photo small enough to send. Drawing it again also leaves behind everything the camera wrote in
 * the file, such as where it was taken.
 */
export async function toJpeg(photo: Blob): Promise<JpegImage> {
  const picture = await createImageBitmap(photo);
  const canvas = document.createElement('canvas');
  Object.assign(canvas, fitWithin(picture.width, picture.height, limits.longestSide));
  canvas.getContext('2d')?.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const most = limits.maxBytes * LETTERS_PER_BYTE;
  const data = limits.qualities
    .map((quality) => encode(canvas, quality))
    .find((letters) => letters !== '' && letters.length <= most);
  if (data === undefined) throw new Error('The photo is still too large when made smaller');
  return { type: 'image/jpeg', data };
}
