import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { Messages } from '../../components/messages.tsx';
import { Stepper } from '../../components/stepper.tsx';
import { CardTitle, Label } from '../../components/text.tsx';
import {
  choicesIn,
  chosenOption,
  optionCounts,
  withChoice,
  withCount,
  type RecipeChoice,
} from '../../menu/meal-draft.ts';
import type { MenuPage, OpenMenu } from '../../menu/use-menu-page.ts';

interface ChoiceProps {
  open: OpenMenu;
  change: MenuPage['change'];
}

/** Everyone has the same, so one is picked. */
function OneForAll({ open, change, found }: ChoiceProps & { found: RecipeChoice }) {
  const { recipe, recipeName, choice } = found;
  return (
    <Choices
      label={`${recipeName}: ${choice.label}`}
      options={choice.options}
      selected={chosenOption(open.draft, found)}
      onSelect={(option) => change(withChoice(open.draft, recipe, choice.id, option))}
    />
  );
}

/** Some of each. The first option takes whoever is not counted in another. */
function SplitByHand({ open, change, found }: ChoiceProps & { found: RecipeChoice }) {
  const [first, ...others] = optionCounts(open.draft, found);
  if (!first) return null;
  return (
    <>
      <Label>{`${found.recipeName}: ${found.choice.label}`}</Label>
      <p>{`${first.label}: ${first.people}`}</p>
      {others.map(({ id, label, people, most }) => (
        <Stepper
          key={id}
          label={label}
          unit={`person having ${label.toLowerCase()}`}
          value={people}
          min={0}
          max={most}
          onChange={(wanted) => change(withCount(open.draft, found, id, wanted))}
        />
      ))}
    </>
  );
}

/** How the dishes are done this time. Named people's preferences answer the split ones. */
export function MealChoices(props: ChoiceProps) {
  const { menu, draft, catalogue, counted } = props.open;
  const all = choicesIn(menu, draft, catalogue.recipes);
  if (all.length === 0) return null;
  const isSplit = ({ choice }: RecipeChoice) => choice.split === true;
  return (
    <Card label="How it is done">
      <CardTitle>How it is done</CardTitle>
      {all
        .filter((found) => !isSplit(found))
        .map((found) => (
          <OneForAll key={`${found.recipe}/${found.choice.id}`} {...props} found={found} />
        ))}
      {!counted &&
        all
          .filter(isSplit)
          .map((found) => (
            <SplitByHand key={`${found.recipe}/${found.choice.id}`} {...props} found={found} />
          ))}
      {counted && (
        <>
          <Messages title="From what people prefer" tone="sunken" lines={counted.lines} />
          <Messages title="Not known" tone="planned" lines={counted.undecided} />
        </>
      )}
    </Card>
  );
}
