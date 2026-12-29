import type { Ingredient, Recipe } from '@cooking-assistant/core';
import type { Flag } from '../components/status-flag.tsx';

/** How sure a recipe is about something. Nothing is said when it is confirmed. */
export function certaintyFlag(status: Ingredient['status']): Flag | undefined {
  if (status === 'planned') return { tone: 'planned', text: 'Planned' };
  if (status === 'not-recorded') return { tone: 'neutral', text: 'Not recorded' };
  return undefined;
}

/** On a recipe the assistant made up, until somebody has cooked it. */
export const untestedFlag = ({ untested }: Pick<Recipe, 'untested'>): Flag | undefined =>
  untested && { tone: 'unconfirmed', text: 'Not cooked yet' };
