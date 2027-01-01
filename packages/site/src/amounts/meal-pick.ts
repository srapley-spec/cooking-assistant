/** How much to make of a whole meal, while it is being picked: who is eating, and any dish that goes by what there is. */
import { dishesOf, type HowMuchQuestion, type Plan } from '@cooking-assistant/core';
import { answerInWords, answerOf, pickedFirst, type Picked, type Size } from './how-much-view.ts';

type Questions = readonly HowMuchQuestion[];

/** By dish. The number eating is the same in each. */
export type MealPicked = Readonly<Record<string, Picked>>;

export const mealPickedFirst = (questions: Questions, people: number): MealPicked =>
  Object.fromEntries(
    questions.map((question) => [question.recipe.id, pickedFirst(question, people)]),
  );

/** One dish picked another way. The number eating is changed for every dish at once. */
export const withPicked = (meal: MealPicked, dish: string, to: Picked): MealPicked =>
  Object.fromEntries(
    Object.entries({ ...meal, [dish]: to }).map(([id, one]) => [id, { ...one, people: to.people }]),
  );

/** Null while what is typed for any dish is no amount. */
export function sizeOfMeal(questions: Questions, meal: MealPicked): Size | null {
  const answers = questions.flatMap((question) => {
    const { id } = question.recipe;
    const answer = meal[id] && answerOf(question, meal[id]);
    return answer ? [[id, answer] as const] : [];
  });
  const [first] = Object.values(meal);
  if (answers.length < questions.length) return null;
  return { answers: Object.fromEntries(answers), people: first?.people };
}

/** The same meal with one dish in it, to work out what that one comes to. */
export const onlyWith = (plan: Plan, dish: string): Plan => ({
  ...plan,
  courses: plan.courses
    .filter(({ dishes }) => dishes.includes(dish))
    .map((course) => ({ ...course, dishes: [dish] })),
});

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export const isOfSeveral = (plan: Plan): boolean => dishesOf(plan).length > 1;

/** What was said: who it is for, then each dish that goes by what there is. Null until all is said. */
export function mealInWords(questions: Questions, plan: Plan): string[] | null {
  const said = questions.map((question) => ({
    ...{ name: question.recipe.name, by: question.answer?.by },
    words: answerInWords(question, plan),
  }));
  if (said.some(({ words }) => words === null)) return null;
  const several = isOfSeveral(plan);
  return [
    ...said
      .filter(({ by }) => by === 'people')
      .slice(0, 1)
      .map(({ words }) => words ?? ''),
    ...said
      .filter(({ by }) => by === 'ingredient')
      .map(({ name, words }) => (several ? `${name}: ${lowerFirst(words ?? '')}` : (words ?? ''))),
  ];
}
