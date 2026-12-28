import type { Ingredient } from '@cooking-assistant/core';
import type { Flag } from '../components/status-flag.tsx';

/** How sure a recipe is about something. Nothing is said when it is confirmed. */
export function certaintyFlag(status: Ingredient['status']): Flag | undefined {
  if (status === 'planned') return { tone: 'planned', text: 'Planned' };
  if (status === 'not-recorded') return { tone: 'neutral', text: 'Not recorded' };
  return undefined;
}
