import { render } from 'preact-render-to-string';
import { expect, test } from 'vitest';
import type { DishLook } from '../library/dish-look.ts';
import { DishPicture } from './dish-picture.tsx';
import { RowsCard } from './rows-card.tsx';
import { RecipeTile } from './shelf.tsx';
import { SaidCard } from './said-card.tsx';
import { Note } from './text.tsx';

const soup: DishLook = { photo: null, found: null, tone: 2, meal: 'Lunch' };
const unfiled: DishLook = { photo: null, found: null, tone: null, meal: null };
const row = (title: string, look = soup) => ({ href: `/${title}`, title, look });

test('across the top of a recipe, the picture wears a tab with its type of meal, in its colour', () => {
  const picture = render(<DishPicture look={soup} shape="card" />);
  expect(picture).toContain('tabbed tabbed--dish-2');
  expect(picture).toContain('<span class="tab">Lunch</span>');
  expect(picture).toContain('dish-picture--tone-2');
});

test('a recipe filed under no type of meal has no tab, and neither has a small picture', () => {
  expect(render(<DishPicture look={unfiled} shape="card" />)).not.toContain('tab');
  expect(render(<DishPicture look={soup} shape="row" />)).not.toContain('tab');
  expect(render(<DishPicture look={soup} shape="tile" />)).not.toContain('tab');
});

test('in a list the recipes share one card, and each filed one has a small tab in its colour', () => {
  const list = render(<RowsCard title="All recipes" rows={[row('Soup'), row('Toast', unfiled)]} />);
  expect(list.match(/class="card /g)).toHaveLength(1);
  expect(list.match(/class="tab /g)).toHaveLength(1);
  expect(list).toContain('<span class="tab tab--in-line tabbed--dish-2">Lunch</span>');
});

test('saved feedback is in the plain face, because an assistant may have worded it', () => {
  const said = render(
    <SaidCard tone="done" verdict="Keep it" about="Soup" text="More basil" by="From the cook" />,
  );
  expect(said).toContain('<p>More basil</p>');
  expect(said).not.toContain('class="note"');
});

test('the handwriting is its own piece, for words somebody typed', () => {
  expect(render(<Note>About half past twelve</Note>)).toBe(
    '<p class="note">About half past twelve</p>',
  );
});

test('a name among others stops at three lines, on a row and on a card of a shelf', () => {
  const list = render(<RowsCard title="All recipes" rows={[row('Soup')]} />);
  expect(list).toContain('<span class="title-clamp">Soup</span>');
  const tile = render(<RecipeTile href="/soup" kind="Recipe" title="Soup" detail="" look={soup} />);
  expect(tile).toContain('class="section-title title-clamp"');
});

test('what a recipe contains has a line of its own under the marks, not a place among them', () => {
  const list = render(
    <RowsCard
      title="All recipes"
      rows={[{ ...row('Soup'), cooked: true, detail: 'Winter', allergens: 'Contains gluten' }]}
    />,
  );
  expect(list).toContain('</span><span class="caption row__allergens">Contains gluten</span>');
  expect(list).toMatch(/row__marked">.*Winter<\/span><\/span><span class="caption row__allergens"/);
});
