/** The number that lets in a screen that cannot open a link. */

const GROUP = /(\d{4})(?=\d)/g;
/** The household code is never this short, so one box can take either. */
const NUMBER = /^\d{1,12}$/;

export const isInviteNumber = (typed: string): boolean => NUMBER.test(typed.replaceAll(/\s/g, ''));

/** In fours, to read across a room. */
export const spaced = (digits: string): string => digits.replaceAll(GROUP, '$1 ');
