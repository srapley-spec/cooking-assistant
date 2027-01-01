import type { HowMuchPage, HowMuchPick } from '../amounts/use-how-much.ts';
import { withIngredient } from '../amounts/how-much-view.ts';
import meal from '../config/meal.json';
import { count } from '../format/words.ts';
import { Button } from './button.tsx';
import { Card } from './card.tsx';
import { Choices, type Option } from './choices.tsx';
import { Field } from './field.tsx';
import { Messages } from './messages.tsx';
import { Select } from './select.tsx';
import { Stepper } from './stepper.tsx';
import { Caption } from './text.tsx';

type Way = 'people' | 'ingredient';

const WAYS: Option<Way>[] = [
  { id: 'people', label: 'For the people eating' },
  { id: 'ingredient', label: 'From what I have' },
];

/** The question itself. What each answer needs to know comes under it. */
export const WhichWay = ({ by, onPick }: { by: Way; onPick: (by: Way) => void }) => (
  <Choices label="How much should it make?" options={WAYS} selected={by} onSelect={onPick} />
);

export const HowManyEating = ({
  people,
  onChange,
}: {
  people: number;
  onChange: (people: number) => void;
}) => (
  <Stepper
    label="How many are eating"
    value={people}
    min={1}
    max={meal.mostPeople}
    unit="person"
    onChange={onChange}
  />
);

function ForPeople({ page: { picked, pick, namedHref } }: { page: HowMuchPick }) {
  if (namedHref) {
    return (
      <Caption>
        {`${count(picked.people, 'person', 'people')} eating.`} <a href={namedHref}>Change who</a>
      </Caption>
    );
  }
  return (
    <HowManyEating people={picked.people} onChange={(people) => pick({ ...picked, people })} />
  );
}

function FromIngredient({ page: { question, picked, pick } }: { page: HowMuchPick }) {
  const unit = question.keys.find(({ id }) => id === picked.ingredient)?.unit;
  return (
    <>
      <Select
        label="Which ingredient"
        options={question.keys.map(({ id, item }) => ({ id, label: item }))}
        selected={picked.ingredient}
        onSelect={(ingredient) => pick(withIngredient(question, picked, ingredient))}
      />
      <Field
        numeric
        label={unit ? `How much you have, in ${unit}` : 'How many you have'}
        value={picked.quantity}
        onInput={(quantity) => pick({ ...picked, quantity })}
      />
    </>
  );
}

/** The question with its likely answer picked, and every amount that answer comes to. */
export function AskHowMuch({ page }: { page: HowMuchPick }) {
  const { picked, pick, result, isUnclear } = page;
  return (
    <>
      <WhichWay by={picked.by} onPick={(by) => pick({ ...picked, by })} />
      {picked.by === 'people' ? <ForPeople page={page} /> : <FromIngredient page={page} />}
      <p aria-live="polite">
        {result
          ? result.uses
          : isUnclear
            ? 'Type an amount to see what it makes.'
            : 'The amounts will be on the next screen.'}
      </p>
      <Messages title="Worth knowing" tone="planned" lines={result?.warnings ?? []} />
    </>
  );
}

/** Before a saved meal is cooked. Once somebody has answered, it is a line that can be changed. */
export function HowMuch({ page, saving }: { page: HowMuchPage | null; saving: boolean }) {
  if (!page) return null;
  const { said, result } = page;
  if (said) {
    return (
      <Card label="How much it makes">
        <p>{said}</p>
        <Messages title="Worth knowing" tone="planned" lines={result?.warnings ?? []} />
        <Button disabled={saving} onPress={page.askAgain}>
          Change how much
        </Button>
      </Card>
    );
  }
  return (
    <Card label="How much to make">
      <AskHowMuch page={page} />
      <Button kind="primary" disabled={saving || page.isUnclear} onPress={page.confirm}>
        Make this much
      </Button>
    </Card>
  );
}
