/** What a device used by everyone says instead of a person. */
export const SHARED = 'shared';

/** The people themselves, without the shared entry. */
export const membersOf = (people: string[]): string[] => people.filter((id) => id !== SHARED);
