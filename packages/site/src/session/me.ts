/** Whoever this device is signed in as, as every screen shows them. */
import type { Face } from '@cooking-assistant/core';
import { readable } from '../format/words.ts';
import { SHARED } from '../household/members.ts';

export interface Me {
  name: string;
  /** What the picture of them says to somebody who cannot see it. */
  signedInAs: string;
  /** Their own picture, once they have chosen one. */
  face: Face | null;
  /** Shown until then. Null when it is nobody in particular. */
  initial: string | null;
}

/** `person` is null when it is not known who that is. */
export function toMe(person: string | null, face: Face | null = null): Me {
  if (person === null) {
    return { name: 'Signed in', signedInAs: 'Signed in', face: null, initial: null };
  }
  if (person === SHARED) {
    return {
      name: 'A shared device',
      signedInAs: 'Signed in, as a shared device',
      face: null,
      initial: null,
    };
  }
  const name = readable(person);
  return { name, signedInAs: `Signed in as ${name}`, face, initial: name.charAt(0) };
}
