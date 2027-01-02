/** How much of a dish to make, while it is being picked: what was typed, and what it comes to. */
import {
  fromKey,
  previewIngredients,
  type HowMuch,
  type HowMuchQuestion,
  type KeyIngredient,
  type Library,
  type Notice,
  type Plan,
  type RecipeMap,
  type SavedPlan,
} from '@cooking-assistant/core';
import { parseNumber } from '../format/parse.ts';
import { formatIngredient } from '../format/quantity.ts';
import { count, inWords } from '../format/words.ts';
import { draftOf, toPlan, type MealDraft } from '../menu/meal-draft.ts';
import { sourceOf, type MealSource } from '../menu/meal-source.ts';

export interface Picked {
  by: HowMuch['by'];
  /** The ingredient to go by, by id. */
  ingredient: string;
  /** As typed. */
  quantity: string;
  people: number;
}

const keyOf = ({ keys }: HowMuchQuestion, id: string): KeyIngredient | undefined =>
  keys.find((key) => key.id === id);

/** What is picked already when it is asked: what was said before, or else what is likely. */
export function pickedFirst(question: HowMuchQuestion, people: number): Picked {
  const from = question.answer ?? question.likely;
  const [first] = question.keys;
  const key =
    from.by === 'ingredient' ? from : { ingredient: first?.id, quantity: first?.quantity };
  return {
    ...{ by: from.by, people },
    ingredient: key.ingredient ?? '',
    quantity: String(key.quantity ?? ''),
  };
}

/** Going by something else starts from as much of it as this meal uses if nobody says. */
export const withIngredient = (
  question: HowMuchQuestion,
  picked: Picked,
  ingredient: string,
): Picked => ({
  ...{ ...picked, ingredient },
  quantity: String(keyOf(question, ingredient)?.quantity ?? ''),
});

/** Null while what is typed is no amount. */
export function answerOf(question: HowMuchQuestion, picked: Picked): HowMuch | null {
  const { by, ingredient, quantity } = picked;
  if (by === 'people') return { by };
  const key = keyOf(question, ingredient);
  const amount = parseNumber(quantity);
  return key && amount !== null && amount > 0 ? fromKey({ ...key, quantity: amount }) : null;
}

/** What a person said about how much to make of each dish. */
export interface Size {
  answers: Readonly<Record<string, HowMuch>>;
  /** How many are eating, if that was said here. */
  people?: number | undefined;
}

export function sizeOf(question: HowMuchQuestion, picked: Picked, people?: number): Size | null {
  const answer = answerOf(question, picked);
  return answer && { answers: { [question.recipe.id]: answer }, people };
}

const withAnswers = <T extends Pick<Plan, 'amounts'>>(plan: T, { answers }: Size): T => ({
  ...plan,
  amounts: { ...plan.amounts, ...answers },
});

/** A meal as it is being chosen, with this much of its dish. Split choices are counted again. */
export function toSizedPlan(
  source: MealSource,
  draft: MealDraft,
  recipes: RecipeMap,
  { size, saved }: { size?: Size | undefined; saved?: Plan | undefined },
): Omit<Plan, 'id'> {
  const headCount = size?.people ?? draft.headCount;
  const plan = toPlan(source, { ...draft, headCount }, recipes, saved);
  return size ? withAnswers(plan, size) : plan;
}

/** The same for a meal that is saved. Where people were named, their number stays. */
export function resized(saved: SavedPlan, library: Library, size: Size): Plan {
  const { plan, coming } = saved;
  const isNamed = (coming?.ids.length ?? 0) > 0;
  if (isNamed || (size.people ?? plan.headCount) === plan.headCount) return withAnswers(plan, size);
  const source = sourceOf(plan, library);
  const draft = draftOf(saved, source, Date.now());
  return { ...toSizedPlan(source, draft, library.recipes, { size, saved: plan }), id: plan.id };
}

const ABOUT_AMOUNTS: readonly Notice['kind'][] = [
  'too-few-portions',
  'fixed-amounts',
  'another-size',
  'ask-how-much',
];

export const isAboutAmounts = ({ kind }: Pick<Notice, 'kind'>): boolean =>
  ABOUT_AMOUNTS.includes(kind);

export interface HowMuchResult {
  /** Every amount it comes to, in a sentence. */
  uses: string;
  warnings: string[];
}

/** Worked out by the same code as the steps and the shopping, so it is what they will say. */
export function resultOf(plan: Plan, recipes: RecipeMap): HowMuchResult | null {
  const worked = previewIngredients(plan, recipes);
  if (!worked.ok) return null;
  const lines = worked.ingredients
    .filter(({ quantity }) => quantity !== undefined)
    .map(formatIngredient);
  return {
    uses: `That is ${inWords(lines)}.`,
    warnings: worked.notices.filter(isAboutAmounts).map(({ message }) => message),
  };
}

/** What was said, for a screen that no longer has to ask. */
export function answerInWords(question: HowMuchQuestion, { headCount }: Plan): string | null {
  const { answer } = question;
  if (!answer) return null;
  if (answer.by === 'people') return `Made for the ${count(headCount, 'person', 'people')} eating.`;
  const key = keyOf(question, answer.ingredient);
  return key ? `Made from ${formatIngredient({ ...key, quantity: answer.quantity })}.` : null;
}
