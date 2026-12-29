import { Button, LinkButton } from '../../components/button.tsx';
import { ButtonRow } from '../../components/button-row.tsx';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { MealSteps } from '../../components/meal-steps.tsx';
import { Messages } from '../../components/messages.tsx';
import { Caption, CardTitle, Label } from '../../components/text.tsx';
import type { MealCard } from '../../week/meal-card.ts';
import type { WeekPage } from '../../week/use-week-page.ts';
import type { DayChoice } from '../../week/week-view.ts';

/** Shows only one meal's food in the list beside the days. Null where the list is a screen away. */
export type Narrow = { only: string | null; setOnly: (plan: string | null) => void } | null;

interface MealProps {
  meal: MealCard;
  page: WeekPage;
  moveTo: DayChoice[];
  narrow: Narrow;
}

function Food({ meal, narrow }: Pick<MealProps, 'meal' | 'narrow'>) {
  const { id, name, food, shopHref } = meal;
  if (!food) return null;
  const isOnly = narrow?.only === id;
  return (
    <>
      <p>
        <strong>{food.inHouse}</strong>
      </p>
      <Caption>{food.rest}</Caption>
      {narrow ? (
        <Button
          pressed={isOnly}
          label={`Show only its shopping: ${name}`}
          onPress={() => narrow.setOnly(isOnly ? null : id)}
        >
          Show only its shopping
        </Button>
      ) : (
        <LinkButton href={shopHref} label={`Its shopping: ${name}`}>
          Its shopping
        </LinkButton>
      )}
    </>
  );
}

function Moving({ meal, page, moveTo }: MealProps) {
  return (
    <>
      <Choices
        label={`Move ${meal.name} to`}
        options={moveTo.filter(({ id }) => id !== meal.date)}
        selected={null}
        onSelect={(date) => page.move(meal.id, date)}
      />
      <Caption>
        Its plan, and what is in the house for it, move with it. Any other day is under Choose.
      </Caption>
      {page.hasUnsaved(meal.id) && (
        <Caption>
          Something you changed under Choose is not saved yet. Save it there first, or it is out of
          date once the meal moves.
        </Caption>
      )}
    </>
  );
}

function Removing({ meal: { id, name, stillOnList }, page }: MealProps) {
  return (
    <Card tone="sunken">
      <p>
        {`Take ${name} off the week? Its plan goes, and this cannot be undone. Food ticked as in the house for it is kept as spare. ${stillOnList}`}
      </p>
      <Button kind="primary" disabled={page.changes.saving} onPress={() => page.remove(id)}>
        {`Remove ${name}`}
      </Button>
    </Card>
  );
}

type Way = 'move' | 'remove';

const WAYS: Record<Way, { open: string; close: string }> = {
  move: { open: 'Move', close: 'Leave it here' },
  remove: { open: 'Remove', close: 'Keep it' },
};

interface WayButtonProps extends Pick<MealProps, 'meal' | 'page'> {
  what: Way;
  isOpen: boolean;
}

function WayButton({ what, isOpen, meal: { id, name }, page }: WayButtonProps) {
  const word = WAYS[what][isOpen ? 'close' : 'open'];
  return (
    <Button
      expanded={isOpen}
      label={`${word}: ${name}`}
      onPress={() => page.toggle({ what, of: id })}
    >
      {word}
    </Button>
  );
}

const PANELS = { move: Moving, remove: Removing };

function Change(props: MealProps) {
  const { meal, page } = props;
  const { opened } = page;
  const isOpen = (what: Way) => opened?.what === what && opened.of === meal.id;
  const ways = ['move', 'remove'] as const;
  return (
    <>
      <ButtonRow>
        {ways.map((what) => (
          <WayButton key={what} what={what} isOpen={isOpen(what)} meal={meal} page={page} />
        ))}
      </ButtonRow>
      {ways.filter(isOpen).map((what) => {
        const Panel = PANELS[what];
        return <Panel key={what} {...props} />;
      })}
    </>
  );
}

/** One meal: what it is, how far it has got, and its food. Every stage opens from here. */
export function MealOnDay(props: MealProps) {
  const { meal, narrow } = props;
  const { name, about, steps, broken, canChange } = meal;
  return (
    <Card label={name}>
      <Label>{about}</Label>
      <CardTitle>{name}</CardTitle>
      <Messages title="Needs a look" tone="planned" lines={broken === null ? [] : [broken]} />
      <MealSteps meal={{ steps, note: null }} label={`Stages of ${name}`} inCard />
      <Food meal={meal} narrow={narrow} />
      {canChange && <Change {...props} />}
    </Card>
  );
}
