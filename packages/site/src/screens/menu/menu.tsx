import type { CookRecord } from '@cooking-assistant/core';
import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { Field } from '../../components/field.tsx';
import { HeartsFor } from '../../components/hearts-for.tsx';
import { Section, SideBySide } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { MealSteps } from '../../components/meal-steps.tsx';
import { Messages } from '../../components/messages.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { Switch } from '../../components/switch.tsx';
import { Caption, CardTitle, Label, SectionTitle } from '../../components/text.tsx';
import { lastTime } from '../../menu/last-time.ts';
import { withDish, withServeAt } from '../../menu/meal-draft.ts';
import { toMenuView, type CourseView, type DishRow } from '../../menu/menu-view.ts';
import type { MenuPage, OpenMenu } from '../../menu/use-menu-page.ts';
import { mealSteps } from '../../meal/meal-steps.ts';
import { MealChoices } from './meal-choices.tsx';
import './menu.css';
import { WhoIsComing } from './who-is-coming.tsx';

const KITCHENS = [
  { id: 'home', label: 'Home' },
  { id: 'away', label: 'Somewhere else' },
] as const;

function Dish({ dish, onChange }: { dish: DishRow; onChange: (included: boolean) => void }) {
  return (
    <li class="menu__dish">
      <Switch label={dish.name} on={dish.included} onChange={onChange} />
      <Caption>
        {dish.detail} · <a href={dish.href}>See the recipe</a>
      </Caption>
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

function Ready({ open, page }: { open: OpenMenu; page: MenuPage }) {
  const { menu, draft, catalogue } = open;
  const view = toMenuView(menu, draft, catalogue.recipes);
  return (
    <Page title={view.title} label={view.label} current="recipes" wide>
      <MealSteps steps={mealSteps({ current: 'choose', menu: menu.id, plan: page.plan })} />
      {view.summary && <p>{view.summary}</p>}
      {page.signedIn && <HeartsFor target={{ level: 'menu', id: menu.id }} name={menu.name} />}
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
    <Page title="Menu" current="recipes">
      <LoadedView state={page.state}>{() => null}</LoadedView>
    </Page>
  );
}
