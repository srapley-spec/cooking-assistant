import meal from '../config/meal.json';
import type { SizeQuestion } from '../new-recipe/use-new-size.ts';
import { Button } from './button.tsx';
import { Card } from './card.tsx';
import { Field } from './field.tsx';
import { HowManyEating, WhichWay } from './how-much.tsx';
import { Select } from './select.tsx';
import { Caption, CardTitle } from './text.tsx';

const UNITS = [
  { id: '', label: 'Counted, such as 5' },
  ...meal.units.map((id) => ({ id, label: id })),
];

function FromWhatThereIs({ question: { size, pick } }: { question: SizeQuestion }) {
  return (
    <>
      <Field
        label="What you have"
        value={size.item}
        placeholder="Ripe bananas"
        maxLength={meal.mostLettersInAFood}
        onInput={(item) => pick({ ...size, item })}
      />
      <Field
        numeric
        label="How much"
        value={size.quantity}
        onInput={(quantity) => pick({ ...size, quantity })}
      />
      <Select
        label="Measured in"
        options={UNITS}
        selected={size.unit}
        onSelect={(unit) => pick({ ...size, unit })}
      />
      <Caption>The recipe uses exactly this much, and everything else is made to fit.</Caption>
    </>
  );
}

/** Asked every time a new recipe is to be written, with the likely answer picked. */
export function NewSizeCard({ question }: { question: SizeQuestion }) {
  const { name, size, pick, isUnclear, confirm, cancel } = question;
  return (
    <Card label="How much to make">
      <CardTitle>{name}</CardTitle>
      <WhichWay by={size.by} onPick={(by) => pick({ ...size, by })} />
      {size.by === 'people' ? (
        <HowManyEating people={size.people} onChange={(people) => pick({ ...size, people })} />
      ) : (
        <FromWhatThereIs question={question} />
      )}
      <Button kind="primary" disabled={isUnclear} onPress={confirm}>
        Write it
      </Button>
      <Button onPress={cancel}>Not yet</Button>
    </Card>
  );
}
