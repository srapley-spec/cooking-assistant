import { expect, test } from 'vitest';
import { menu } from '../../../../tests/fixtures/index.ts';
import { editOf, newMenuEdit, toMenu, withDish } from './edit-menu.ts';
import { resume } from './resume-menu.ts';

const menus = { [menu.id]: menu };
const renamed = { ...menu, name: 'Sunday lunch' };
const kept = { edit: editOf(renamed), was: menu };
const made = {
  edit: { ...withDish(newMenuEdit(), 'main', 'example-roast'), name: 'Easter' },
  was: null,
};

test('changes to a menu nobody has saved since are gone on with', () => {
  expect(resume(kept, menu, menus)).toEqual({
    edit: kept.edit,
    notice: expect.stringContaining('not saved yet') as string,
  });
  expect(resume(made, null, menus).edit).toEqual(made.edit);
  expect(resume(null, menu, menus)).toEqual({ edit: null, notice: null });
});

test('changes that were saved, though nobody heard, are not offered again', () => {
  expect(resume(kept, renamed, { [menu.id]: renamed })).toEqual({ edit: null, notice: null });
  const saved = toMenu(made.edit, null, menus);
  const { edit, notice } = resume(made, null, { ...menus, [saved.id]: saved });
  expect(edit).toBeNull();
  expect(notice).toContain('was saved');
});

test('changes to a menu somebody else has saved since are not shown over theirs', () => {
  const theirs = { ...menu, name: 'Theirs' };
  const { edit, notice } = resume(kept, theirs, { [menu.id]: theirs });
  expect(edit).toBeNull();
  expect(notice).toContain('Somebody saved this menu');
});
