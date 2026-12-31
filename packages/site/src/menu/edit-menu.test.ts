import { expect, test } from 'vitest';
import type { Menu } from '@cooking-assistant/core';
import { validateMenu } from '@cooking-assistant/core';
import { menu, recipes } from '../../../../tests/fixtures/index.ts';
import {
  editOf,
  isSameMenu,
  missingFromMenu,
  newMenuEdit,
  toMenu,
  withCourse,
  withCourseEarlier,
  withCourseName,
  withDish,
  withDishEarlier,
  withoutCourse,
  withoutDish,
} from './edit-menu.ts';

const menus = { [menu.id]: menu };
const lunch = () => editOf(menu);
const coursesOf = ({ courses }: Pick<Menu, 'courses'>) =>
  courses.map(({ id, dishes }) => [id, dishes]);

test('a new menu is saved with only the courses that have something in them', () => {
  const [, main] = newMenuEdit().courses;
  const edit = {
    ...withDish(newMenuEdit(), main?.id ?? '', 'example-roast'),
    name: '  Easter lunch ',
    filing: { typeOfMeal: ['Lunch'], timeOfYear: [] },
  };
  const made = toMenu(edit, null, menus);
  expect(made).toEqual({
    v: 1,
    id: 'easter-lunch',
    name: 'Easter lunch',
    typeOfMeal: ['Lunch'],
    courses: [{ id: 'main', name: 'Main', dishes: ['example-roast'] }],
  });
  expect(validateMenu(made, { recipes })).toMatchObject({ ok: true });
});

test('a menu changed and not touched is the menu as it was, with a course nobody filled in', () => {
  const odd: Menu = {
    ...menu,
    summary: 'As it was.',
    courses: [...menu.courses, { id: 'puddings', name: 'Puddings', dishes: [] }],
  };
  expect(toMenu(editOf(odd), odd, menus)).toEqual(odd);
  const emptied = withoutDish(editOf(odd), 'example-soup');
  expect(toMenu(emptied, odd, menus).courses.map(({ id }) => id)).toEqual(['main', 'puddings']);
});

test('a dish goes in one course only, and moves up one at a time', () => {
  const again = withDish(lunch(), 'main', 'example-soup');
  expect(again).toEqual(lunch());
  const moved = withDishEarlier(lunch(), 'main', 'example-batch-puddings');
  expect(coursesOf(moved)[1]).toEqual([
    'main',
    ['example-roast', 'example-batch-puddings', 'example-steamed-veg'],
  ]);
  expect(withDishEarlier(lunch(), 'main', 'example-roast')).toEqual(lunch());
  expect(withDishEarlier(lunch(), 'main', 'not-there')).toEqual(lunch());
});

test('courses are added, moved, renamed and removed, and a renamed one keeps its id', () => {
  const three = withCourse(withCourse(lunch(), 'Main'), 'Cheese');
  expect(three.courses.map(({ id }) => id)).toEqual(['starter', 'main', 'main-2', 'cheese']);
  expect(withCourseEarlier(three, 'cheese').courses.map(({ id }) => id)).toEqual([
    'starter',
    'main',
    'cheese',
    'main-2',
  ]);
  expect(withCourseEarlier(three, 'starter')).toEqual(three);
  expect(withCourseName(three, 'main', 'Roast').courses[1]).toMatchObject({
    id: 'main',
    name: 'Roast',
  });
  expect(coursesOf(withoutCourse(lunch(), 'main'))).toEqual([['starter', ['example-soup']]]);
});

test('the name of a course is saved without the spaces round it', () => {
  const { courses } = toMenu(withCourseName(lunch(), 'main', '  Roast '), menu, menus);
  expect(courses[1]?.name).toBe('Roast');
});

test('it says what is missing, one thing at a time', () => {
  const named = { ...newMenuEdit(), name: 'Easter' };
  const filled = withDish(named, 'main', 'example-roast');
  expect(missingFromMenu(newMenuEdit(), null, menus)).toBe('Give the menu a name.');
  expect(missingFromMenu(named, null, menus)).toBe('Add at least one dish.');
  expect(missingFromMenu(filled, null, menus)).toBeNull();
  expect(missingFromMenu(withCourseName(filled, 'main', ' '), null, menus)).toBe(
    'Give every course a name.',
  );
  const same = { ...filled, name: menu.name.toUpperCase() };
  expect(missingFromMenu(same, null, menus)).toBe('There is already a menu with this name.');
  expect(missingFromMenu(same, menu, menus)).toBeNull();
});

test('two menus are the same whatever order their files are in, and not if anything differs', () => {
  const { name, ...rest } = menu;
  expect(isSameMenu(menu, { ...rest, name })).toBe(true);
  expect(isSameMenu(undefined, null)).toBe(true);
  expect(isSameMenu(menu, null)).toBe(false);
  for (const other of [
    { ...menu, name: 'Other' },
    { ...menu, summary: 'Other' },
    { ...menu, timeOfYear: [] },
    { ...menu, courses: menu.courses.toReversed() },
  ]) {
    expect(isSameMenu(menu, other)).toBe(false);
  }
});
