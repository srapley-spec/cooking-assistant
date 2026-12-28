import { matchesGlob } from 'node:path';

/** For file types: cameras and phones write .JPG and .HEIC. The globs are in lower case. */
export function matchesAnyCase(path: string, globs: readonly string[]): boolean {
  return matchesAny(path.toLowerCase(), globs);
}

export function matchesAny(path: string, globs: readonly string[]): boolean {
  return globs.some((glob) => matchesGlob(path, glob));
}
