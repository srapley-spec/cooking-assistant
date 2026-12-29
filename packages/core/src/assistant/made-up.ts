import type { Recipe } from '../types.ts';

/** What a recipe the assistant wrote itself says it is from. */
export const MADE_UP = 'Made up by Claude';

/** Still true once somebody has cooked it, unlike `untested`. */
export const isMadeUp = ({ source }: Pick<Recipe, 'source'>): boolean => source.title === MADE_UP;
