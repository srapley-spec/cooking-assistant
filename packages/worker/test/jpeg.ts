/** The smallest files that are laid out as a JPEG is. There is no real picture in them. */

const letters = (text: string) => [...text].map((char) => char.charCodeAt(0));

/** One labelled piece of a JPEG, such as 0xe1 for where and when it was taken. */
export function segment(kind: number, body: string): number[] {
  const length = body.length + 2;
  return [0xff, kind, length >> 8, length & 0xff, ...letters(body)];
}

export const jpeg = (segments: number[][] = []): Uint8Array =>
  Uint8Array.from([
    ...[0xff, 0xd8, ...segments.flat()],
    ...[0xff, 0xda, 0x00, 0x02, 0x01, 0x02, 0x03, 0xff, 0xd9],
  ]);
