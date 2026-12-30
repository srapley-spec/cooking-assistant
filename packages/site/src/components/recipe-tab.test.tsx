import { render } from 'preact-render-to-string';
import { expect, test } from 'vitest';
import type { DishLook } from '../library/dish-look.ts';
import { DishPicture } from './dish-picture.tsx';
import { RowsCard } from './rows-card.tsx';
import { SaidCard } from './said-card.tsx';

const soup: DishLook = { photo: null, tone: 2, meal: 'Lunch' };
const unfiled: DishLook = { photo: null, tone: null, meal: null };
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

test('set apart, each recipe is a card of its own with its tab, under the one title', () => {
  const list = render(
    <RowsCard apart title="All recipes" rows={[row('Soup'), row('Toast', unfiled)]} />,
  );
  expect(list.match(/class="card /g)).toHaveLength(2);
  expect(list.match(/class="tab"/g)).toHaveLength(1);
  expect(list).toContain('aria-label="All recipes"');
  expect(list).toContain('tabbed tabbed--dish-2');
});

test('left together, the rows share one card and none has a tab', () => {
  const list = render(<RowsCard title="Waiting for you" rows={[row('Soup'), row('Toast')]} />);
  expect(list.match(/class="card /g)).toHaveLength(1);
  expect(list).not.toContain('class="tab"');
});

test('what somebody said is in the handwriting, and what the app says about it is not', () => {
  const said = render(
    <SaidCard tone="done" verdict="Keep it" about="Soup" text="More basil" by="From the cook" />,
  );
  expect(said).toContain('<p class="note">More basil</p>');
  expect(said).not.toContain('<p class="note">Keep it');
});
