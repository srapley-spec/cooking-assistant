import type { CookState, MealCook } from '@cooking-assistant/core';
import { useEffect, useState } from 'preact/hooks';
import type { LiveCook } from '../live/cook-connection.ts';
import { useMeal, type KnownMeal, type Meal } from '../meal/use-meal.ts';
import { isMeal } from './cook-notice.ts';

export interface CookMeal {
  meal: Meal;
  /** False when nothing is being cooked and nobody asked about a meal. */
  isAboutMeal: boolean;
  /** The meal that has been cooked, so that it can be talked over. */
  finished: string | null;
  /** The plan the person came from, when that is not being cooked and has not been. */
  toStart: string | null;
}

function stateOf(cook: CookState): MealCook['state'] {
  if (!isMeal(cook)) return 'prep';
  return cook.finished ? 'finished' : 'cooking';
}

/** The meal that ended here. The Worker stops sending it after a moment, so its id is held. */
function useEnded(cook: CookState | null): string | null {
  const [ended, setEnded] = useState<string | null>(null);
  useEffect(() => {
    if (cook) setEnded(stateOf(cook) === 'finished' ? cook.id : null);
  }, [cook]);
  return ended;
}

function knownFrom({ cook }: LiveCook, ended: string | null, asked: string | undefined): KnownMeal {
  if (cook) return { cookId: cook.id, cook: { id: cook.id, state: stateOf(cook) } };
  if (ended !== null) return { cookId: ended, cook: { id: ended, state: 'finished' } };
  return { plan: asked };
}

/** Whether the meal someone came from has still to be started, whatever else is being cooked. */
function isToStart({ link, cook }: LiveCook, meal: Meal, asked: string): boolean {
  if (cook) return meal.found && meal.plan !== asked;
  return link === 'idle' && meal.settled && meal.cook?.state !== 'finished';
}

/** The meal being cooked, or while nothing is, the one just finished or the one `asked` about. */
export function useCookMeal(live: LiveCook, asked: string | undefined): CookMeal {
  const ended = useEnded(live.cook);
  const known = knownFrom(live, ended, asked);
  const meal = useMeal('cook', known);
  return {
    meal,
    isAboutMeal: known.cookId !== undefined || known.plan !== undefined,
    finished: meal.cook?.state === 'finished' ? meal.cook.id : null,
    toStart: asked !== undefined && isToStart(live, meal, asked) ? asked : null,
  };
}
