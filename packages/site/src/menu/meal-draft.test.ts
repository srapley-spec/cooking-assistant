import { validatePlan, type Plan } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { menu, plan, recipes } from '../../../../tests/fixtures/index.ts';
import { movePlan } from '../meal/move-plan.ts';
import {
  choicesIn,
  chosenOption,
  countsFor,
  dishesChosen,
  missingFrom,
  draftOf,
  newDraft,
  toPlan,
  withChoice,
  withDish,
  withServeAt,
  type MealDraft,
} from './meal-draft.ts';
import { toMenuView } from './menu-view.ts';

const NOW = Date.parse('2031-01-03T10:00:00Z');
const CARROTS = 'example-steamed-carrots';
const saved = { revision: 1, plan, coming: null };
const fresh = newDraft(menu, NOW);
const asSaved = (made: Omit<Plan, 'id'>): Plan => ({ ...made, id: 'made' });
const problems = (made: Omit<Plan, 'id'>) => validatePlan(asSaved(made), { recipes }).errors;
const doneness = () => {
  const found = choicesIn(menu, fresh, recipes).find(({ choice }) => choice.split);
  if (!found) throw new Error('the invented menu has no split choice');
  return found.choice;
};

test('a new meal makes every dish, and is a plan the server accepts', () => {
  const made = toPlan(menu, fresh, recipes);
  expect(made.courses.map(({ dishes }) => dishes)).toEqual(menu.courses.map((c) => c.dishes));
  expect(problems(made)).toEqual([]);
});

test('a course with nothing left in it is dropped, with the rows tied to it', () => {
  const draft = withDish(draftOf(saved, menu, NOW), 'example-soup', false);
  const made = toPlan(menu, draft, recipes, plan);
  expect(made.courses.map(({ id }) => id)).toEqual(['main']);
  expect(made.extraRows).toEqual([]);
  expect(problems(made)).toEqual([]);
  expect(dishesChosen(menu, draft)).toBe(3);
  expect(dishesChosen(menu, withDish(draft, 'example-soup', true))).toBe(4);
});

test('opening a saved meal and saving it unchanged loses nothing', () => {
  const amounts: Plan['amounts'] = { [CARROTS]: { by: 'people' } };
  const was: Plan = { ...plan, amounts, cooks: 3, ahead: 'morning' };
  const made = asSaved(toPlan(menu, draftOf(saved, menu, NOW), recipes, was));
  expect(made.cooks).toBe(3);
  expect(made.ahead).toBe('morning');
  expect(made.amounts).toEqual(amounts);
  expect(made.adaptations).toEqual(plan.adaptations);
  expect(made.extraRows).toEqual(plan.extraRows);
  expect(made.choices).toEqual(plan.choices);
  expect(made.courses.map(({ serveAt }) => Date.parse(serveAt))).toEqual(
    plan.courses.map(({ serveAt }) => Date.parse(serveAt)),
  );
});

test('fewer people never leaves more counted than are eating', () => {
  const draft = { ...draftOf(saved, menu, NOW), headCount: 1 };
  expect(countsFor(draft, CARROTS, doneness())).toEqual({ crunchy: 0, soft: 1 });
  expect(problems(toPlan(menu, draft, recipes, plan))).toEqual([]);
});

test('whoever is not counted elsewhere has the first option', () => {
  const draft = withChoice({ ...fresh, headCount: 6 }, CARROTS, 'doneness', { soft: 2 });
  expect(countsFor(draft, CARROTS, doneness())).toEqual({ crunchy: 4, soft: 2 });
});

test('one choice for everyone is shown and saved as it was made', () => {
  const draft = withChoice(fresh, CARROTS, 'glaze', 'honey');
  const glaze = choicesIn(menu, draft, recipes).find(({ choice }) => choice.id === 'glaze');
  if (!glaze) throw new Error('the invented carrots have no glaze');
  expect(chosenOption(draft, glaze)).toBe('honey');
  expect(chosenOption(fresh, glaze)).toBe('plain');
  expect(toPlan(menu, draft, recipes).choices?.[CARROTS]).toMatchObject({ glaze: 'honey' });
});

test('choices in a dish left out are neither asked nor saved', () => {
  const draft = withDish(
    withChoice(fresh, CARROTS, 'glaze', 'honey'),
    'example-steamed-veg',
    false,
  );
  expect(choicesIn(menu, draft, recipes)).toEqual([]);
  expect(toPlan(menu, draft, recipes).choices).toEqual({});
});

test('a cleared day or time is asked for, and only for what is being cooked', () => {
  expect(missingFrom(menu, fresh)).toBeNull();
  expect(missingFrom(menu, { ...fresh, date: '' })).toBe('Choose the day.');
  const untimed = withServeAt(fresh, 'main', '');
  expect(missingFrom(menu, untimed)).toBe('Choose when to eat: Main.');
  const main = menu.courses.find(({ id }) => id === 'main')?.dishes ?? [];
  const without = main.reduce((draft, dish) => withDish(draft, dish, false), untimed);
  expect(missingFrom(menu, without)).toBeNull();
  const none = menu.courses.flatMap(({ dishes }) => dishes);
  expect(missingFrom(menu, { ...fresh, leftOut: none })).toBe('Choose at least one dish.');
});

test('each course keeps its own time', () => {
  const made = toPlan(menu, withServeAt(fresh, 'main', '20:15'), recipes);
  expect(made.courses[1]?.serveAt).toContain('T20:15:00');
  expect(made.courses[0]?.serveAt).not.toContain('T20:15:00');
});

test('a course after midnight stays on its own night, however it came to be there', () => {
  const local = (date: string, time: string) => new Date(`${date}T${time}`).toISOString();
  const [starter, main] = plan.courses;
  if (!starter || !main) throw new Error('the invented plan has two courses');
  const late = {
    ...plan,
    courses: [
      { ...starter, serveAt: local('2031-01-05', '23:30') },
      { ...main, serveAt: local('2031-01-06', '00:15') },
    ],
  };
  const afterMidnight = Date.parse(local('2031-01-06', '00:15'));
  const mainOf = (made: Omit<Plan, 'id'>) => Date.parse(made.courses[1]?.serveAt ?? '');
  const reopened = draftOf({ ...saved, plan: late }, menu, NOW);
  expect(mainOf(toPlan(menu, reopened, recipes, late))).toBe(afterMidnight);
  const cleared = withServeAt(draftOf(saved, menu, NOW), 'main', '');
  const retyped = withServeAt(cleared, 'main', '00:15');
  expect(mainOf(toPlan(menu, retyped, recipes, plan))).toBe(afterMidnight);
  const typed = withServeAt(draftOf(saved, menu, NOW), 'main', '00:15');
  expect(mainOf(toPlan(menu, typed, recipes, plan))).toBe(afterMidnight);
  const earlier = withServeAt(reopened, 'main', '23:45');
  expect(mainOf(toPlan(menu, earlier, recipes, late))).toBe(
    Date.parse(local('2031-01-05', '23:45')),
  );
});

test('a course after midnight shows its day, and shows none while the meal has no day', () => {
  const late = withServeAt(draftOf(saved, menu, NOW), 'main', '00:15');
  const days = (draft: MealDraft) => toMenuView(menu, draft, recipes).courses.map(({ day }) => day);
  expect(days(late)).toEqual([null, 'Monday 6 January']);
  expect(days({ ...late, date: '' })).toEqual([null, null]);
});

test('the recipes a meal was pinned to stay pinned when it is saved again', () => {
  const pinned = { ...plan, pins: { 'example-soup': 'abc123' } };
  expect(
    toPlan(menu, draftOf({ ...saved, plan: pinned }, menu, NOW), recipes, pinned).pins,
  ).toEqual(pinned.pins);
});

test('moving a meal moves every course and timed row, and past midnight the date', () => {
  const timed = { ...plan, extraRows: [{ id: 'ring', text: 'Ring', at: '2031-01-05T12:00:00Z' }] };
  const later = movePlan(timed, 24 * 60);
  expect(later.date).toBe('2031-01-06');
  expect(Date.parse(later.extraRows?.[0]?.at ?? '')).toBe(Date.parse('2031-01-06T12:00:00Z'));
  expect(movePlan(later, -24 * 60).courses.map(({ serveAt }) => Date.parse(serveAt))).toEqual(
    plan.courses.map(({ serveAt }) => Date.parse(serveAt)),
  );
});
