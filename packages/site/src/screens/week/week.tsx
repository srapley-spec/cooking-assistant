import type { ComponentChildren } from 'preact';
import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Section, SideBySide } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Notice } from '../../components/notice.tsx';
import { OfferRow } from '../../components/offer-row.tsx';
import { Page } from '../../components/page.tsx';
import { LinkRow, Rows, type LinkRowProps } from '../../components/rows.tsx';
import { Segments } from '../../components/segments.tsx';
import { Caption, Label } from '../../components/text.tsx';
import { TitleRow } from '../../components/title-row.tsx';
import { ROUTES, withQuery } from '../../routes.ts';
import type { OpenWeek, WeekPage } from '../../week/use-week-page.ts';
import type { WeekDay } from '../../week/week-view.ts';
import { AddMeal } from './add-meal.tsx';
import { MealOnDay, type Narrow } from './meal-on-day.tsx';

export type WeekShows = 'days' | 'shopping' | 'both';

interface WeekScreenProps {
  page: WeekPage;
  shows: WeekShows;
  narrow: Narrow;
  freezer: LinkRowProps;
  shopping: (week: OpenWeek) => ComponentChildren;
}

type DaysProps = { week: OpenWeek } & Pick<WeekScreenProps, 'page' | 'narrow'>;

type DayProps = DaysProps & { day: WeekDay };

const isAddingTo = ({ page: { opened }, day }: DayProps): boolean =>
  opened?.what === 'add' && opened.of === day.date;

/** Opens and closes the way to add something to a day. */
function AddButton(props: DayProps) {
  const { day, page } = props;
  const isOpen = isAddingTo(props);
  const says = isOpen ? 'Close adding a meal for' : 'Add a meal for';
  return (
    <Button
      expanded={isOpen}
      label={`${says} ${day.inWords}`}
      onPress={() => page.toggle({ what: 'add', of: day.date })}
    >
      {isOpen ? 'Close' : 'Add a meal'}
    </Button>
  );
}

function Day(props: DayProps) {
  const { day, week, page, narrow } = props;
  return (
    <Section>
      <TitleRow title={day.title}>
        <AddButton {...props} />
      </TitleRow>
      {day.meals.length === 0 && <Caption>Nothing planned.</Caption>}
      {isAddingTo(props) && <AddMeal day={day} week={week} page={page} />}
      {day.meals.map((meal) => (
        <MealOnDay
          key={meal.id}
          meal={meal}
          page={page}
          moveTo={week.view.moveTo}
          narrow={narrow}
        />
      ))}
    </Section>
  );
}

/** What was just done, with a way to take it back where there is one. */
function JustDone({ changes }: Pick<WeekPage, 'changes'>) {
  const { done, undo, saving } = changes;
  if (done === null) return null;
  return (
    <Card tone="planned">
      <Rows>
        {undo ? (
          <OfferRow
            text={done}
            action="Undo"
            label={`Undo: ${done}`}
            disabled={saving}
            onPress={undo}
          />
        ) : (
          <li>{done}</li>
        )}
      </Rows>
    </Card>
  );
}

function Legend() {
  return (
    <Card tone="sunken">
      <Label>How to read a meal</Label>
      <p>✓ done · ● under way · ! needs a look · a number: not reached</p>
      <Caption>Every stage opens from here, reached or not. Looking ahead starts nothing.</Caption>
    </Card>
  );
}

function Days(props: DaysProps) {
  const { week, page } = props;
  const { days, later } = week.view;
  return (
    <>
      <div role="status">
        <JustDone changes={page.changes} />
      </div>
      {days.map((day) => (
        <Day key={day.date} day={day} {...props} />
      ))}
      {later.length > 0 && <Label>Later</Label>}
      {later.map((day) => (
        <Day key={day.date} day={day} {...props} />
      ))}
      <Button onPress={page.showMore}>Show the week after</Button>
      <Legend />
    </>
  );
}

const viewsOf = ({ state }: WeekPage) => {
  const left = state.kind === 'ready' ? state.value.left : null;
  return [
    { id: 'days', label: 'Days', href: ROUTES.week },
    {
      id: 'shopping',
      label: left === null ? 'Shopping' : `Shopping · ${left}`,
      href: withQuery(ROUTES.week, { view: 'shopping' }),
    },
  ];
};

const CUPBOARD: LinkRowProps = {
  href: ROUTES.cupboard,
  title: 'In the cupboard',
  detail: 'What is there, and what has run out',
};

/** What is cooked on which day, and one shopping list for all of it. */
export function WeekScreen({ page, shows, narrow, freezer, shopping }: WeekScreenProps) {
  return (
    <Page title="This week" label={page.label} current="week" wide>
      {shows !== 'both' && <Segments label="Week" segments={viewsOf(page)} current={shows} />}
      <Card rows>
        <Rows>
          <LinkRow {...freezer} />
          <LinkRow {...CUPBOARD} />
        </Rows>
      </Card>
      <Notice>{page.problem}</Notice>
      <LoadedView state={page.state}>
        {(week) => {
          if (shows === 'shopping') return <Section>{shopping(week)}</Section>;
          const days = <Days week={week} page={page} narrow={narrow} />;
          if (shows === 'days') return days;
          return <SideBySide even first={days} second={<Section>{shopping(week)}</Section>} />;
        }}
      </LoadedView>
    </Page>
  );
}
