import { type CookRecord, type Recipe, type Target } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import type { Catalogue } from '../../catalogue/catalogue.ts';
import { Button, LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { CookedMark } from '../../components/cooked-mark.tsx';
import { Field } from '../../components/field.tsx';
import { HeartsFor } from '../../components/hearts-for.tsx';
import { Section, SideBySide } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Messages } from '../../components/messages.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { RecipeDetails } from '../../components/recipe-details.tsx';
import { Switch } from '../../components/switch.tsx';
import { Caption, CardTitle, Label, SectionTitle } from '../../components/text.tsx';
import { cookedHere } from '../../library/cooked-here.ts';
import { editMenuPath } from '../../library/library-text.ts';
import { lastTime } from '../../menu/last-time.ts';
import { withDish, withServeAt } from '../../menu/meal-draft.ts';
import { onlyDish, type MealSource } from '../../menu/meal-source.ts';
import { toMenuView, type CourseView, type DishRow } from '../../menu/menu-view.ts';
import type { MenuPage, OpenMenu } from '../../menu/use-menu-page.ts';
import { toRecipeView } from '../../recipe/recipe-view-model.ts';
import { MealChoices } from './meal-choices.tsx';
import './menu.css';
import { WhoIsComing } from './who-is-coming.tsx';

const KITCHENS = [
  { id: 'home', label: 'Home' },
  { id: 'away', label: 'Somewhere else' },
] as const;

interface DishProps {
  dish: DishRow;
  catalogue: Catalogue;
  onChange: (included: boolean) => void;
}

/** It opens where it is, so that reading it does not leave the meal. */
function DishRecipe({ recipe, catalogue }: { recipe: Recipe; catalogue: Catalogue }) {
  const [open, setOpen] = useState(false);
  const cooked = cookedHere(catalogue, recipe);
  const toggle = open ? 'Hide the recipe' : 'See the recipe';
  return (
    <>
      <Button expanded={open} label={`${toggle}: ${recipe.name}`} onPress={() => setOpen(!open)}>
        {toggle}
      </Button>
      {open && (
        <>
          {cooked !== undefined && (
            <p>
              <CookedMark cooked={cooked} />
            </p>
          )}
          <RecipeDetails recipe={toRecipeView(recipe, catalogue.recipes)} />
        </>
      )}
    </>
  );
}

function Dish({ dish, catalogue, onChange }: DishProps) {
  const recipe = catalogue.recipes[dish.id];
  return (
    <li class="menu__dish">
      <Switch label={dish.name} on={dish.included} onChange={onChange} />
      <Caption>{dish.detail}</Caption>
      {recipe && <DishRecipe recipe={recipe} catalogue={catalogue} />}
    </li>
  );
}

interface MealProps {
  open: OpenMenu;
  change: MenuPage['change'];
}

function Course({ course, open, change }: MealProps & { course: CourseView }) {
  return (
    <Card label={course.name}>
      <CardTitle>{course.name}</CardTitle>
      <ul class="menu__dishes">
        {course.dishes.map((dish) => (
          <Dish
            key={dish.id}
            dish={dish}
            catalogue={open.catalogue}
            onChange={(included) => change(withDish(open.draft, dish.id, included))}
          />
        ))}
      </ul>
    </Card>
  );
}

function Dishes({ open, change }: MealProps) {
  const view = toMenuView(open.menu, open.draft, open.catalogue.recipes);
  return (
    <Section>
      <SectionTitle>The dishes</SectionTitle>
      <Caption>{view.chosen}</Caption>
      {view.courses.map((course) => (
        <Course key={course.id} course={course} open={open} change={change} />
      ))}
    </Section>
  );
}

function LastTime({ open }: { open: OpenMenu }) {
  const cooks: readonly CookRecord[] = open.catalogue.cooks;
  const last = lastTime(open.menu, cooks);
  if (!last) return null;
  return <Messages title={last.title} tone="plain" lines={last.lines} />;
}

function WhereAndWhen({ open, change }: MealProps) {
  const { draft, menu, catalogue } = open;
  const { courses } = toMenuView(menu, draft, catalogue.recipes);
  return (
    <Card label="Where and when">
      <Choices
        label="Where are you cooking?"
        options={KITCHENS}
        selected={draft.kitchen}
        onSelect={(kitchen) => change({ ...draft, kitchen })}
      />
      {draft.kitchen === 'away' && (
        <Caption>
          The plan uses ordinary kitchen equipment, and temperatures are typed in by hand.
        </Caption>
      )}
      <Field
        label="Day"
        pick="date"
        value={draft.date}
        onInput={(date) => change({ ...draft, date })}
      />
      <Label>When to eat</Label>
      {courses
        .filter(({ dishes }) => dishes.some(({ included }) => included))
        .map(({ id, name, serveAt, day }) => (
          <Field
            key={id}
            label={day === null ? name : `${name}, on ${day}`}
            pick="time"
            value={serveAt}
            onInput={(time) => change(withServeAt(draft, id, time))}
          />
        ))}
    </Card>
  );
}

function Next({ page, missing }: { page: MenuPage; missing: string | null }) {
  const waiting = page.saving || missing !== null;
  return (
    <>
      <Notice>{missing ?? page.problem}</Notice>
      <Button kind="primary" disabled={waiting} onPress={() => page.next('adjust')}>
        Next: adjust this meal
      </Button>
      <Button disabled={waiting} onPress={() => page.next('plan')}>
        Skip adjusting: build the plan
      </Button>
    </>
  );
}

function Meal({ open, page }: { open: OpenMenu; page: MenuPage }) {
  const { change } = page;
  return (
    <>
      <WhereAndWhen open={open} change={change} />
      <WhoIsComing open={open} change={change} />
      <MealChoices open={open} change={change} />
      <Next page={page} missing={open.missing} />
    </>
  );
}

/** A menu, or the one dish. Several dishes on no menu are nothing with a name of their own. */
function whatToHeart(menu: MealSource): Target | null {
  if (menu.id !== undefined) return { level: 'menu', id: menu.id };
  const dish = onlyDish(menu);
  return dish === undefined ? null : { level: 'recipe', id: dish };
}

/** What a household can do to the menu itself, whatever is chosen for one meal. */
function Kept({ menu }: { menu: MealSource }) {
  const target = whatToHeart(menu);
  return (
    <>
      {target && <HeartsFor target={target} name={menu.name} />}
      {menu.id !== undefined && (
        <LinkButton href={editMenuPath(menu.id)}>Change this menu</LinkButton>
      )}
    </>
  );
}

function Ready({ open, page }: { open: OpenMenu; page: MenuPage }) {
  const { menu, draft, catalogue } = open;
  const view = toMenuView(menu, draft, catalogue.recipes);
  return (
    <Page title={view.title} label={view.label} current="recipes" wide meal={page.meal}>
      <Notice>{page.notice}</Notice>
      {view.summary && <p>{view.summary}</p>}
      {page.signedIn && <Kept menu={menu} />}
      <SideBySide
        first={
          <>
            <Dishes open={open} change={page.change} />
            <LastTime open={open} />
          </>
        }
        second={<Meal open={open} page={page} />}
      />
    </Page>
  );
}

/** One menu: its dishes by course, and what is needed to plan it as a meal. */
export function MenuScreen({ page }: { page: MenuPage }) {
  if (page.state.kind === 'ready') return <Ready open={page.state.value} page={page} />;
  return (
    <Page title="Menu" current="recipes" meal={page.meal}>
      <LoadedView state={page.state}>{() => null}</LoadedView>
    </Page>
  );
}
