/** From a recipe to cooking it: now, or on a day. Neither starts a cook. */
import { howMuchToAsk, type Recipe } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import {
  pickedFirst,
  resultOf,
  sizeOf,
  toSizedPlan,
  type Picked,
  type Size,
} from '../amounts/how-much-view.ts';
import type { HowMuchPick } from '../amounts/use-how-much.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import settings from '../config/week.json';
import { addDays } from '../format/time.ts';
import { useSaving } from '../loading/use-saving.ts';
import { newDraft } from '../menu/meal-draft.ts';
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
  /** How much to make. Null for a recipe with no amount to change. */
  howMuch: HowMuchPick | null;
  /** What was typed as the amount is no amount. */
  isUnclear: boolean;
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

/** Only to work its amounts out: a meal has its own id once it is saved. */
const NOT_SAVED = 'not-saved';

/** The question is always asked here, with the likely answer picked, so it is answered by going on. */
function usePickedSize(recipe: Recipe, { recipes }: Catalogue) {
  const [edited, setEdited] = useState<Picked | null>(null);
  const source = dishAlone(recipe);
  const draft = newDraft(source, Date.now());
  const planWith = (size?: Size) => ({
    ...toSizedPlan(source, draft, recipes, { size }),
    id: NOT_SAVED,
  });
  const question = howMuchToAsk(planWith(), recipes);
  if (!question) return { howMuch: null, size: undefined, isUnclear: false };
  const picked = edited ?? pickedFirst(question, draft.headCount);
  // A number nobody touched says nothing about a meal that is on today already.
  const people = picked.people === draft.headCount ? undefined : picked.people;
  const size = sizeOf(question, picked, people) ?? undefined;
  const result = size ? resultOf(planWith(size), recipes) : null;
  const howMuch = { question, picked, pick: setEdited, result, namedHref: null };
  return { howMuch, size, isUnclear: result === null };
}

const nothingToReload = () => undefined;

export function useCookThis(recipe: Recipe, catalogue: Catalogue): CookThisPage {
  const { address, api } = useServices();
  const today = useToday();
  const changes = useMealChanges(today, nothingToReload);
  const opening = useSaving();
  const { howMuch, size, isUnclear } = usePickedSize(recipe, catalogue);
  const [lastDay, setLastDay] = useState<string | null>(null);
  const justPutOn = changes.added && lastDay;
  const putOn = async (date: string) => {
    // A second tap on the same day is a slip, not a second meal.
    if (date === justPutOn) return;
    if (await changes.add(dishAlone(recipe), date, catalogue, size)) setLastDay(date);
  };
  return {
    days: Array.from({ length: settings.daysShown }, (_, index) => {
      const id = addDays(today, index);
      return { id, label: dayChip(id, today) };
    }),
    saving: changes.saving || opening.saving,
    ...{ howMuch, isUnclear },
    problem: opening.problem ?? changes.problem,
    now: () =>
      void opening.run(async () => {
        const id = await planForNow(api, { recipe, library: catalogue, now: Date.now(), size });
        address.go(withQuery(ROUTES.cook, { id }));
      }),
    putOn: (date) => void putOn(date),
    justPutOn,
    done: changes.done,
    undo: changes.undo,
    chooseHref: changes.added && withQuery(ROUTES.menu, { plan: changes.added }),
  };
}
