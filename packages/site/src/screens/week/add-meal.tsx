import { useState } from 'preact/hooks';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { Field } from '../../components/field.tsx';
import { Lovers } from '../../components/hearts.tsx';
import { MakeMenuLink } from '../../components/make-menu-link.tsx';
import { OfferRow } from '../../components/offer-row.tsx';
import { Rows } from '../../components/rows.tsx';
import { Caption, CardTitle, Label } from '../../components/text.tsx';
import { loversOf } from '../../household/heart-views.ts';
import { mealIdeas, type IdeaKind } from '../../week/meal-ideas.ts';
import type { OpenWeek, WeekPage } from '../../week/use-week-page.ts';
import type { WeekDay } from '../../week/week-view.ts';

const KINDS: { id: IdeaKind; label: string }[] = [
  { id: 'dish', label: 'A dish' },
  { id: 'menu', label: 'A menu' },
];

interface AddMealProps {
  day: WeekDay;
  week: OpenWeek;
  page: WeekPage;
}

/** What else there is: how many more were found, and a menu nobody has made yet. */
function More({ kind, note }: { kind: IdeaKind; note: string | null }) {
  return (
    <>
      {note && <Caption>{note}</Caption>}
      {kind === 'menu' && <MakeMenuLink />}
    </>
  );
}

/** Puts something on a day, and nothing more: who is coming and when are set in Choose. */
export function AddMeal({ day, week, page }: AddMealProps) {
  const [kind, setKind] = useState<IdeaKind>('dish');
  const [text, setText] = useState('');
  const { catalogue, hearts } = week;
  const { title, ideas, note } = mealIdeas(kind, text, {
    catalogue,
    hearts: hearts.hearts,
    today: page.today,
  });
  const level = kind === 'menu' ? 'menu' : 'recipe';
  const when = day.date === page.today ? 'today' : `on ${day.inWords}`;
  return (
    <Card label={`Add a meal ${when}`}>
      <CardTitle>{`What are you cooking ${when}?`}</CardTitle>
      <Choices label="What to add" options={KINDS} selected={kind} onSelect={setKind} />
      <Field
        label="Search your recipes"
        hideLabel
        search
        placeholder="Search your recipes"
        value={text}
        onInput={setText}
      />
      <Label>{title}</Label>
      <Rows>
        {ideas.map((idea) => (
          <OfferRow
            key={idea.id}
            text={idea.name}
            action="Add"
            label={`Add ${idea.name}`}
            disabled={page.changes.saving}
            onPress={() => page.add(idea, day.date)}
          >
            <Lovers lovers={loversOf(hearts, { level, id: idea.id })} />
          </OfferRow>
        ))}
      </Rows>
      <More kind={kind} note={note} />
      <Caption>
        Adding puts it on the day and nothing more. Who is coming and when you eat are set in
        Choose.
      </Caption>
    </Card>
  );
}
