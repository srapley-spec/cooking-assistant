/** The heads in the app's icon, any of which a person can take as their picture. */
export const FACES = ['tousled', 'wavy', 'hooded'] as const;

export type Face = (typeof FACES)[number];
