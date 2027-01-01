/** Asks how much to make of a meal that is saved, once, and keeps the answer with the meal. */
import {
  howMuchToAsk,
  type HowMuchQuestion,
  type Library,
  type Plan,
  type SavedPlan,
} from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { ROUTES, withQuery } from '../routes.ts';
import {
  answerInWords,
  pickedFirst,
  resultOf,
  resized,
  sizeOf,
  type HowMuchResult,
  type Picked,
} from './how-much-view.ts';

export interface HowMuchPick {
  question: HowMuchQuestion;
  picked: Picked;
  pick: (picked: Picked) => void;
  /** Nothing can be made of what is typed. */
  isUnclear: boolean;
  /** Null while it is unclear, or if the dish cannot be worked out here. */
  result: HowMuchResult | null;
  /** Where to change who is coming, when people were named rather than counted. */
  namedHref: string | null;
}

export interface HowMuchPage extends HowMuchPick {
  /** What was said. Null while it is being asked. */
  said: string | null;
  /** Nobody has said, so nothing should be cooked yet. */
  isOpen: boolean;
  askAgain: () => void;
  confirm: () => void;
}

interface MealToSize {
  saved: SavedPlan;
  catalogue: Library;
}

/** What was picked, and the save of the meal it was picked over. */
interface Edit {
  picked: Picked;
  over: SavedPlan;
}

/** Where to change who is coming, if they were named: a number cannot replace them. */
const whereNamed = ({ coming, plan }: SavedPlan): string | null =>
  coming && coming.ids.length > 0 ? withQuery(ROUTES.menu, { plan: plan.id }) : null;

/** Null when there is nothing to ask: a meal of several dishes, or one with no amounts. */
export function useHowMuch(
  meal: MealToSize | null,
  save: (plan: Plan) => void,
): HowMuchPage | null {
  const [edit, setEdit] = useState<Edit | null>(null);
  const question = meal && howMuchToAsk(meal.saved.plan, meal.catalogue.recipes);
  if (!question) return null;
  const { saved, catalogue } = meal;
  // Once the meal is saved with it, what was picked here is done with.
  const edited = edit?.over === saved ? edit.picked : null;
  const pick = (to: Picked) => setEdit({ picked: to, over: saved });
  const picked = edited ?? pickedFirst(question, saved.plan.headCount);
  const size = sizeOf(question, picked, picked.people);
  const sized = size && resized(saved, catalogue, size);
  return {
    ...{ question, picked, pick, isUnclear: size === null },
    result: sized && resultOf(sized, catalogue.recipes),
    namedHref: whereNamed(saved),
    said: edited ? null : answerInWords(question, saved.plan),
    isOpen: question.answer === undefined,
    askAgain: () => pick(picked),
    confirm: () => {
      if (sized) save(sized);
    },
  };
}
