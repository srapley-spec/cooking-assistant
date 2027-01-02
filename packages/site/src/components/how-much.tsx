import './how-much.css';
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
import { Caption, CardTitle } from './text.tsx';

const UNCLEAR = 'Type an amount to see what it makes.';
const NO_DISH: Option = { id: '', label: 'None' };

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
        {result ? result.uses : isUnclear ? UNCLEAR : 'The amounts will be on the next screen.'}
      </p>
      <Messages title="Worth knowing" tone="planned" lines={result?.warnings ?? []} />
    </>
  );
}

/** A dish that goes by what there is of something, in a meal that goes by who is eating. */
function DishFromIngredient({ page }: { page: HowMuchPick }) {
  const { question, picked, pick, result } = page;
  return (
    <div class="how-much__dish" role="group" aria-label={question.recipe.name}>
      <CardTitle>{question.recipe.name}</CardTitle>
      <FromIngredient page={page} />
      <p aria-live="polite">{result?.uses ?? UNCLEAR}</p>
      <Button onPress={() => pick({ ...picked, by: 'people' })}>
        For the people eating instead
      </Button>
    </div>
  );
}

/** One question for the whole meal. Only a dish somebody picks, or a cake, has one of its own. */
function AskForMeal({ page: { dishes, warnings } }: { page: HowMuchPage }) {
  const [first] = dishes;
  const forPeople = dishes.filter(({ picked }) => picked.by === 'people');
  const choose = (id: string) => {
    const dish = forPeople.find(({ question }) => question.recipe.id === id);
    dish?.pick({ ...dish.picked, by: 'ingredient' });
  };
  return (
    <>
      {first && <ForPeople page={first} />}
      {dishes
        .filter(({ picked }) => picked.by === 'ingredient')
        .map((dish) => (
          <DishFromIngredient key={dish.question.recipe.id} page={dish} />
        ))}
      {forPeople.length > 0 && (
        <Select
          label="Make a dish from what I have instead"
          options={[
            NO_DISH,
            ...forPeople.map(({ question: { recipe } }) => ({ id: recipe.id, label: recipe.name })),
          ]}
          selected=""
          onSelect={choose}
        />
      )}
      <Messages title="Worth knowing" tone="planned" lines={warnings} />
    </>
  );
}

const Question = ({ page }: { page: HowMuchPage }) => {
  const [only] = page.dishes;
  if (page.isOfSeveral) return <AskForMeal page={page} />;
  return only ? <AskHowMuch page={only} /> : null;
};

/** Before a saved meal is cooked. Once somebody has answered, it is a line that can be changed. */
export function HowMuch({ page, saving }: { page: HowMuchPage | null; saving: boolean }) {
  if (!page) return null;
  const { said, warnings } = page;
  if (said) {
    return (
      <Card label="How much it makes">
        {said.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <Messages title="Worth knowing" tone="planned" lines={warnings} />
        <Button disabled={saving} onPress={page.askAgain}>
          Change how much
        </Button>
      </Card>
    );
  }
  return (
    <Card label="How much to make">
      <Question page={page} />
      <Button kind="primary" disabled={saving || page.isUnclear} onPress={page.confirm}>
        Make this much
      </Button>
    </Card>
  );
}
