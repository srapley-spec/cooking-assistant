/** The heads in the app's icon, any of which a person can take as their picture. */
export const FACES = ['tousled', 'wavy', 'hooded'] as const;

export type Face = (typeof FACES)[number];

/** Each is called what it shows, and never who. */
export const FACE_NAMES: Record<Face, string> = {
  tousled: 'Glasses',
  wavy: 'Long hair',
  hooded: 'Hood',
};
