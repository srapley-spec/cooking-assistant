/** A menu while it is being made or changed. Nothing here is saved. */
import {
  asWritten,
  filedAs,
  filingOf,
  newId,
  type Course,
  type Filing,
  type Menu,
} from '@cooking-assistant/core';
import settings from '../config/menu-editor.json';

export interface MenuEdit {
  name: string;
  /** In the order they are served. */
  courses: Course[];
  filing: Filing;
}

type Menus = Readonly<Record<string, Menu>>;

const courseNamed = (name: string, others: readonly Course[]): Course => ({
  id: newId(
    name,
    others.map(({ id }) => id),
  ),
  name,
  dishes: [],
});

export const withCourse = (edit: MenuEdit, name: string): MenuEdit => ({
  ...edit,
  courses: [...edit.courses, courseNamed(name, edit.courses)],
});

/** The usual courses with nothing in them. Those still empty when it is saved are left out. */
export const newMenuEdit = (): MenuEdit =>
  settings.newCourses.reduce(withCourse, { name: '', courses: [], filing: filingOf({}) });

export const editOf = (menu: Menu): MenuEdit => ({
  name: menu.name,
  courses: menu.courses,
  filing: filingOf(menu),
});

/** One place nearer the start. The first stays where it is. */
function earlier<T>(items: readonly T[], at: number): T[] {
  const item = items[at];
  if (at <= 0 || item === undefined) return [...items];
  return [...items.slice(0, at - 1), item, ...items.slice(at - 1, at), ...items.slice(at + 1)];
}

const changeCourse = (edit: MenuEdit, id: string, to: (course: Course) => Course): MenuEdit => ({
  ...edit,
  courses: edit.courses.map((course) => (course.id === id ? to(course) : course)),
});

/** The course keeps its id, so a meal already planned from the menu still knows it. */
export const withCourseName = (edit: MenuEdit, id: string, name: string): MenuEdit =>
  changeCourse(edit, id, (course) => ({ ...course, name }));

export const withoutCourse = (edit: MenuEdit, id: string): MenuEdit => ({
  ...edit,
  courses: edit.courses.filter((course) => course.id !== id),
});

export const withCourseEarlier = (edit: MenuEdit, id: string): MenuEdit => ({
  ...edit,
  courses: earlier(
    edit.courses,
    edit.courses.findIndex((course) => course.id === id),
  ),
});

export const dishesOf = ({ courses }: Pick<Menu, 'courses'>): string[] =>
  courses.flatMap(({ dishes }) => dishes);

/** A dish is on a menu once, because its steps are named after it. */
export const withDish = (edit: MenuEdit, course: string, dish: string): MenuEdit =>
  dishesOf(edit).includes(dish)
    ? edit
    : changeCourse(edit, course, (was) => ({ ...was, dishes: [...was.dishes, dish] }));

export const withoutDish = (edit: MenuEdit, dish: string): MenuEdit => ({
  ...edit,
  courses: edit.courses.map((course) => ({
    ...course,
    dishes: course.dishes.filter((id) => id !== dish),
  })),
});

export const withDishEarlier = (edit: MenuEdit, course: string, dish: string): MenuEdit =>
  changeCourse(edit, course, (was) => ({
    ...was,
    dishes: earlier(was.dishes, was.dishes.indexOf(dish)),
  }));

/**
 * The menu to save. A course with nothing in it is left out, unless the menu was already saved with
 * it empty: that says there was one, and what was in it is not known.
 */
export function toMenu({ name, courses, filing }: MenuEdit, was: Menu | null, menus: Menus): Menu {
  const wasEmpty = (was?.courses ?? []).filter(({ dishes }) => dishes.length === 0);
  const isKept = ({ id, dishes }: Course) =>
    dishes.length > 0 || wasEmpty.some((empty) => empty.id === id);
  const written = name.trim();
  const menu: Menu = {
    ...(was ?? { v: 1, id: newId(written, Object.keys(menus)) }),
    name: written,
    courses: courses.filter(isKept).map((course) => ({ ...course, name: course.name.trim() })),
  };
  return filedAs(menu, filing);
}

/** What has to be put right before it can be saved, or null when nothing has. */
export function missingFromMenu(edit: MenuEdit, was: Menu | null, menus: Menus): string | null {
  const name = edit.name.trim();
  if (name === '') return 'Give the menu a name.';
  const others = Object.values(menus).filter(({ id }) => id !== was?.id);
  const names = others.map((menu) => menu.name);
  if (names.includes(asWritten(names, name))) return 'There is already a menu with this name.';
  if (dishesOf(edit).length === 0) return 'Add at least one dish.';
  const unnamed = edit.courses.some((course) => course.name.trim() === '');
  return unnamed ? 'Give every course a name.' : null;
}

/** Whether two say the same, however their files are written. */
export function isSameMenu(one: Menu | null | undefined, other: Menu | null | undefined): boolean {
  const said = (menu: Menu | null | undefined) =>
    menu
      ? JSON.stringify([
          menu.name,
          menu.summary ?? null,
          Object.values(filingOf(menu)),
          menu.courses.map(({ id, name, dishes }) => [id, name, dishes]),
        ])
      : null;
  return said(one) === said(other);
}
