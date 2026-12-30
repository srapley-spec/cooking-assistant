/** From a recipe to cooking it: now, or on a day. Neither starts a cook. */
import type { Recipe } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import type { Catalogue } from '../catalogue/catalogue.ts';
import settings from '../config/week.json';
import { addDays } from '../format/time.ts';
import { useSaving } from '../loading/use-saving.ts';
import { dishAlone } from '../menu/meal-source.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { useServices } from '../services.ts';
import { dayChip } from '../week/day-words.ts';
import { useMealChanges } from '../week/use-meal-changes.ts';
import { useToday } from '../week/use-today.ts';
import { planForNow } from './plan-for-now.ts';

export interface CookThisPage {
  days: { id: string; label: string }[];
  saving: boolean;
  problem: string | null;
  /** Opens the cook, timed from now, for somebody to look at and start. */
  now: () => void;
  putOn: (date: string) => void;
  /** The day it was just put on, until that is undone. */
  justPutOn: string | null;
  /** What was put on a day, in a sentence. */
  done: string | null;
  undo: (() => void) | null;
  /** Where to say who is coming and when to eat, for the meal just put on a day. */
  chooseHref: string | null;
}

const nothingToReload = () => undefined;

export function useCookThis(recipe: Recipe, catalogue: Catalogue): CookThisPage {
  const { address, api } = useServices();
  const today = useToday();
  const changes = useMealChanges(today, nothingToReload);
  const opening = useSaving();
  const [lastDay, setLastDay] = useState<string | null>(null);
  const justPutOn = changes.added && lastDay;
  const putOn = async (date: string) => {
    // A second tap on the same day is a slip, not a second meal.
    if (date === justPutOn) return;
    if (await changes.add(dishAlone(recipe), date, catalogue)) setLastDay(date);
  };
  return {
    days: Array.from({ length: settings.daysShown }, (_, index) => {
      const id = addDays(today, index);
      return { id, label: dayChip(id, today) };
    }),
    saving: changes.saving || opening.saving,
    problem: opening.problem ?? changes.problem,
    now: () =>
      void opening.run(async () => {
        const id = await planForNow(api, { recipe, library: catalogue, now: Date.now() });
        address.go(withQuery(ROUTES.cook, { id }));
      }),
    putOn: (date) => void putOn(date),
    justPutOn,
    done: changes.done,
    undo: changes.undo,
    chooseHref: changes.added && withQuery(ROUTES.menu, { plan: changes.added }),
  };
}
