import { lookup, repeated } from '../lookup.ts';
import type { Problem } from '../problem.ts';
import type { Choice, Menu, Plan, RecipeMap } from '../types.ts';

interface Context {
  recipes?: RecipeMap | undefined;
}

type Courses = Pick<Menu, 'courses'>;

/** A dish appears once in a meal, because its steps are named after it. */
export const coursesAreClear = ({ courses }: Courses): Problem[] => [
  ...repeated(courses.map(({ id }) => id)).map((id) => ({
    path: 'courses',
    message: `"${id}" is used more than once`,
  })),
  ...repeated(courses.flatMap(({ dishes }) => dishes)).map((id) => ({
    path: 'courses',
    message: `the dish "${id}" is listed more than once`,
  })),
];

export function recipesExist({ courses }: Courses, { recipes }: Context): Problem[] {
  if (!recipes) return [];
  return courses.flatMap(({ dishes }, index) =>
    dishes
      .filter((id) => !lookup(recipes, id))
      .map((id) => ({ path: `courses/${index}/dishes`, message: `there is no recipe "${id}"` })),
  );
}

type Chosen = NonNullable<Plan['choices']>[string][string];

function chosenProblem(chosen: Chosen, choice: Choice, headCount: number): string | undefined {
  const options = typeof chosen === 'string' ? [chosen] : Object.keys(chosen);
  const unknown = options.find((option) => !choice.options.some(({ id }) => id === option));
  if (unknown !== undefined) return `there is no option "${unknown}"`;
  if (typeof chosen === 'string') return undefined;
  if (!choice.split) return 'everyone has the same option, so choose one';
  const total = Object.values(chosen).reduce((sum, count) => sum + count, 0);
  return total > headCount ? `${total} people are counted but ${headCount} are eating` : undefined;
}

export function choiceProblems(plan: Plan, { recipes }: Context): Problem[] {
  if (!recipes) return [];
  return Object.entries(plan.choices ?? {}).flatMap(([recipeId, choices]) => {
    const recipe = lookup(recipes, recipeId);
    if (!recipe) {
      return [{ path: `choices/${recipeId}`, message: `there is no recipe "${recipeId}"` }];
    }
    return Object.entries(choices).flatMap(([choiceId, chosen]) => {
      const choice = recipe.choices?.find(({ id }) => id === choiceId);
      const message = choice
        ? chosenProblem(chosen, choice, plan.headCount)
        : `there is no choice "${choiceId}"`;
      return message ? [{ path: `choices/${recipeId}/${choiceId}`, message }] : [];
    });
  });
}

/** The first course is on the day of the plan. A later one can run past midnight. */
export function dateProblems({ date, courses }: Plan): Problem[] {
  const served = courses[0]?.serveAt.slice(0, date.length) ?? date;
  return served === date
    ? []
    : [{ path: 'date', message: `the plan is for ${date} but the first course is on ${served}` }];
}

export function rowProblems({ extraRows = [], courses }: Plan): Problem[] {
  const twice = repeated(extraRows.map(({ id }) => id)).map((id) => ({
    path: 'extraRows',
    message: `"${id}" is used more than once`,
  }));
  const lost = extraRows.flatMap(({ anchor }, index) =>
    anchor?.course === undefined || courses.some(({ id }) => id === anchor.course)
      ? []
      : [
          {
            path: `extraRows/${index}/anchor/course`,
            message: `there is no course "${anchor.course}"`,
          },
        ],
  );
  return [...twice, ...lost];
}
