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
import { answerOf, resultOf, resized, type HowMuchResult, type Picked } from './how-much-view.ts';
import {
  isOfSeveral,
  mealInWords,
  mealPickedFirst,
  onlyWith,
  sizeOfMeal,
  withPicked,
  type MealPicked,
} from './meal-pick.ts';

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

export interface HowMuchPage {
  /** Each dish with an amount to change. */
  dishes: HowMuchPick[];
  /** Asked once for the whole meal, and not dish by dish. */
  isOfSeveral: boolean;
  warnings: string[];
  /** What was said. Null while it is being asked. */
  said: string[] | null;
  /** Nobody has said, so nothing should be cooked yet. */
  isOpen: boolean;
  /** Nothing can be made of what is typed for one of them. */
  isUnclear: boolean;
  askAgain: () => void;
  confirm: () => void;
}

interface MealToSize {
  saved: SavedPlan;
  catalogue: Library;
}

/** What was picked, and the save of the meal it was picked over. */
interface Edit {
  picked: MealPicked;
  over: SavedPlan;
}

/** Where to change who is coming, if they were named: a number cannot replace them. */
const whereNamed = ({ coming, plan }: SavedPlan): string | null =>
  coming && coming.ids.length > 0 ? withQuery(ROUTES.menu, { plan: plan.id }) : null;

const warningsIn = (sized: Plan | null, { recipes }: Library): string[] =>
  (sized && resultOf(sized, recipes)?.warnings) ?? [];

/** What one dish comes to by itself. In a meal, only for one that goes by what there is. */
function resultFor(dish: string, { by }: Picked, sized: Plan | null, { recipes }: Library) {
  if (!sized || (by === 'people' && isOfSeveral(sized))) return null;
  return resultOf(onlyWith(sized, dish), recipes);
}

interface Asking {
  questions: readonly HowMuchQuestion[];
  picked: MealPicked;
  setPicked: (to: MealPicked) => void;
  /** Null while an amount is unclear. */
  sized: Plan | null;
}

const dishesIn = ({ questions, picked, setPicked, sized }: Asking, meal: MealToSize) =>
  questions.flatMap((question): HowMuchPick[] => {
    const { id } = question.recipe;
    const one = picked[id];
    if (!one) return [];
    return [
      {
        ...{ question, picked: one, isUnclear: answerOf(question, one) === null },
        pick: (to) => setPicked(withPicked(picked, id, to)),
        result: resultFor(id, one, sized, meal.catalogue),
        namedHref: whereNamed(meal.saved),
      },
    ];
  });

/** Null when there is nothing to ask: a meal with no amount that can change. */
export function useHowMuch(
  meal: MealToSize | null,
  save: (plan: Plan) => void,
): HowMuchPage | null {
  const [edit, setEdit] = useState<Edit | null>(null);
  const questions = meal ? howMuchToAsk(meal.saved.plan, meal.catalogue.recipes) : [];
  if (!meal || questions.length === 0) return null;
  const { saved, catalogue } = meal;
  // Once the meal is saved with it, what was picked here is done with.
  const edited = edit?.over === saved ? edit.picked : null;
  const picked = edited ?? mealPickedFirst(questions, saved.plan.headCount);
  const setPicked = (to: MealPicked) => setEdit({ picked: to, over: saved });
  const size = sizeOfMeal(questions, picked);
  const sized = size && resized(saved, catalogue, size);
  return {
    dishes: dishesIn({ questions, picked, setPicked, sized }, meal),
    isOfSeveral: isOfSeveral(saved.plan),
    warnings: warningsIn(sized, catalogue),
    said: edited ? null : mealInWords(questions, saved.plan),
    isOpen: questions.some(({ answer }) => answer === undefined),
    isUnclear: size === null,
    askAgain: () => setPicked(picked),
    confirm: () => {
      if (sized) save(sized);
    },
  };
}
