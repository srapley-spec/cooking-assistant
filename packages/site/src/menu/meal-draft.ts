/** What has been chosen for one meal, while it is being chosen. It becomes a plan when saved. */
import type { Choice, Choices, Coming, Plan, RecipeMap, SavedPlan } from '@cooking-assistant/core';
import meal from '../config/meal.json';
import {
  addDays,
  addDeviceMinutes,
  dateOf,
  daysBetween,
  timeOf,
  zonedTime,
} from '../format/time.ts';
import type { MealSource } from './meal-source.ts';

export interface MealDraft {
  kitchen: Plan['kitchen'];
  /** The calendar day, `2031-01-05`. */
  date: string;
  headCount: number;
  /** The people and groups named, or null when only a number was given. */
  coming: Coming | null;
  /** When each course is eaten, by its id, as `18:30`. */
  serveAt: Readonly<Record<string, string>>;
  /** Courses eaten after midnight, by id: how many days after the meal's own day. */
  daysLater: Readonly<Record<string, number>>;
  /** Dishes not being made this time. */
  leftOut: readonly string[];
  choices: Choices;
}

const without = <T>(items: readonly T[], item: T): T[] => items.filter((one) => one !== item);

/** When each course is eaten, kept as the clock says it and the day it falls on. */
function timesOf(date: string, courses: readonly { id: string; serveAt: string }[]) {
  const by = <T>(value: (serveAt: string) => T): Record<string, T> =>
    Object.fromEntries(courses.map(({ id, serveAt }) => [id, value(serveAt)]));
  return { serveAt: by(timeOf), daysLater: by((at) => daysBetween(date, dateOf(at))) };
}

export function newDraft(menu: MealSource, now: number): MealDraft {
  const date = dateOf(now);
  const first = zonedTime(date, meal.firstCourseAt);
  return {
    kitchen: 'home',
    date,
    headCount: meal.people,
    coming: null,
    ...timesOf(
      date,
      menu.courses.map(({ id }, index) => ({
        id,
        serveAt: addDeviceMinutes(first, index * meal.minutesBetweenCourses),
      })),
    ),
    leftOut: [],
    choices: {},
  };
}

/** Opens a saved plan again. A course left out of it entirely keeps its usual time. */
export function draftOf({ plan, coming }: SavedPlan, menu: MealSource, now: number): MealDraft {
  const cooked = plan.courses.flatMap(({ dishes }) => dishes);
  const usual = newDraft(menu, now);
  const saved = timesOf(plan.date, plan.courses);
  return {
    kitchen: plan.kitchen,
    date: plan.date,
    headCount: plan.headCount,
    coming,
    serveAt: { ...usual.serveAt, ...saved.serveAt },
    daysLater: { ...usual.daysLater, ...saved.daysLater },
    leftOut: menu.courses.flatMap(({ dishes }) => dishes).filter((id) => !cooked.includes(id)),
    choices: plan.choices ?? {},
  };
}

export const withDish = (draft: MealDraft, dish: string, included: boolean): MealDraft => ({
  ...draft,
  leftOut: included ? without(draft.leftOut, dish) : [...without(draft.leftOut, dish), dish],
});

const isAtNight = (time: string | undefined): boolean =>
  time !== undefined && time < meal.nightEndsAt;

/** A quarter past midnight is the end of that evening's meal, not the start of its day. */
export function withServeAt(draft: MealDraft, course: string, time: string): MealDraft {
  const days = isAtNight(draft.serveAt[course]) ? (draft.daysLater[course] ?? 0) : 1;
  return {
    ...draft,
    serveAt: { ...draft.serveAt, [course]: time },
    daysLater: { ...draft.daysLater, [course]: isAtNight(time) ? days : 0 },
  };
}

export function withChoice(
  draft: MealDraft,
  recipe: string,
  choice: string,
  chosen: Choices[string][string],
): MealDraft {
  const others = draft.choices[recipe] ?? {};
  return { ...draft, choices: { ...draft.choices, [recipe]: { ...others, [choice]: chosen } } };
}

/** The device's own picker can clear a day or a time, and a meal needs both. */
export function missingFrom(menu: MealSource, draft: MealDraft): string | null {
  const cooked = menu.courses.filter(({ dishes }) =>
    dishes.some((dish) => !draft.leftOut.includes(dish)),
  );
  if (cooked.length === 0) return 'Choose at least one dish.';
  if (draft.date === '') return 'Choose the day.';
  const untimed = cooked.filter(({ id }) => !draft.serveAt[id]).map(({ name }) => name);
  return untimed.length === 0 ? null : `Choose when to eat: ${untimed.join(', ')}.`;
}

/** How many people have each option. Whoever is not counted elsewhere has the first. */
export function countsFor(
  { choices, headCount }: MealDraft,
  recipe: string,
  { id, options }: Choice,
): Record<string, number> {
  const made = choices[recipe]?.[id];
  const [first, ...rest] = options.map((option) => option.id);
  if (first === undefined) return {};
  let left = headCount;
  const counted = rest.map((option) => {
    const wanted = typeof made === 'object' ? (made[option] ?? 0) : made === option ? headCount : 0;
    const given = Math.min(left, wanted);
    left -= given;
    return [option, given] as const;
  });
  return Object.fromEntries([[first, left], ...counted]);
}

export interface RecipeChoice {
  recipe: string;
  recipeName: string;
  choice: Choice;
}

/** What everyone is having, when they all have the same. The first option until one is picked. */
export function chosenOption({ choices }: MealDraft, { recipe, choice }: RecipeChoice): string {
  const made = choices[recipe]?.[choice.id];
  return typeof made === 'string' ? made : (choice.options[0]?.id ?? '');
}

export interface OptionCount {
  id: string;
  label: string;
  people: number;
  /** As many as could have it without taking from another option that was counted. */
  most: number;
}

/** Each option of a split choice with how many are having it. The first has whoever is left. */
export function optionCounts(draft: MealDraft, { recipe, choice }: RecipeChoice): OptionCount[] {
  const counts = countsFor(draft, recipe, choice);
  const spare = counts[choice.options[0]?.id ?? ''] ?? 0;
  return choice.options.map(({ id, label }) => {
    const people = counts[id] ?? 0;
    return { id, label, people, most: people + spare };
  });
}

/** So many people have this option, taken from or given back to the first. */
export function withCount(
  draft: MealDraft,
  { recipe, choice }: RecipeChoice,
  option: string,
  wanted: number,
): MealDraft {
  const counts = countsFor(draft, recipe, choice);
  return withChoice(draft, recipe, choice.id, { ...counts, [option]: wanted });
}

/** Every choice in the dishes being made and their parts, each recipe once. */
export function choicesIn(menu: MealSource, draft: MealDraft, recipes: RecipeMap): RecipeChoice[] {
  const found = new Set<string>();
  const visit = (id: string): void => {
    if (found.has(id)) return;
    found.add(id);
    for (const part of recipes[id]?.parts ?? []) visit(part.recipe);
  };
  menu.courses
    .flatMap(({ dishes }) => dishes)
    .filter((id) => !draft.leftOut.includes(id))
    .forEach(visit);
  return [...found].flatMap((id) => {
    const recipe = recipes[id];
    return (recipe?.choices ?? []).map((choice) => ({
      recipe: id,
      recipeName: recipe?.name ?? id,
      choice,
    }));
  });
}

/** What the screen shows for every choice this meal still uses, whether or not it was touched. */
function choicesToSave(menu: MealSource, draft: MealDraft, recipes: RecipeMap): Choices {
  const saved: Choices = {};
  for (const found of choicesIn(menu, draft, recipes)) {
    const { recipe, choice } = found;
    const chosen = choice.split ? countsFor(draft, recipe, choice) : chosenOption(draft, found);
    saved[recipe] = { ...saved[recipe], [choice.id]: chosen };
  }
  return saved;
}

export const dishesChosen = (menu: MealSource, { leftOut }: MealDraft): number =>
  menu.courses.flatMap(({ dishes }) => dishes).filter((id) => !leftOut.includes(id)).length;

/** What was said about this meal elsewhere. A row goes with the course it is for. */
function keptFrom(saved: Plan | undefined, isServed: (course: string | undefined) => boolean) {
  const { adaptations, ahead, amounts, cooks, extraRows, pins } = saved ?? {};
  return {
    ...(amounts && { amounts }),
    ...(adaptations && { adaptations }),
    ...(ahead && { ahead }),
    ...(cooks !== undefined && { cooks }),
    ...(extraRows && { extraRows: extraRows.filter(({ anchor }) => isServed(anchor?.course)) }),
    ...(pins && { pins }),
  };
}

/**
 * The plan to save. What was adjusted for this meal is kept, because coming back to change the
 * time must not undo it.
 */
export function toPlan(
  menu: MealSource,
  draft: MealDraft,
  recipes: RecipeMap,
  saved?: Plan,
): Omit<Plan, 'id'> {
  const courses = menu.courses
    .map(({ id, name, dishes }) => ({
      id,
      name,
      serveAt: zonedTime(
        addDays(draft.date, draft.daysLater[id] ?? 0),
        draft.serveAt[id] ?? meal.firstCourseAt,
      ),
      dishes: dishes.filter((dish) => !draft.leftOut.includes(dish)),
    }))
    .filter(({ dishes }) => dishes.length > 0);
  const isServed = (course: string | undefined) =>
    course === undefined || courses.some(({ id }) => id === course);
  return {
    v: 1,
    name: saved?.name ?? menu.name,
    ...(menu.id !== undefined && { menu: menu.id }),
    date: draft.date,
    kitchen: draft.kitchen,
    headCount: draft.headCount,
    courses,
    choices: choicesToSave(menu, draft, recipes),
    ...keptFrom(saved, isServed),
  };
}
