import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { LinkRow, Rows } from '../../components/rows.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import type { WeekShopping } from '../../week/use-week-shopping.ts';
import { SendCard, ShoppingGroups, SpareCard } from '../shop/shopping-list.tsx';

/** Which meals the list is for. */
function For({ shopping }: { shopping: WeekShopping }) {
  const { days, to, setTo, meals, onlyFor, showAll } = shopping;
  if (onlyFor !== null) {
    return (
      <>
        <Caption>{`Only what ${onlyFor} needs.`}</Caption>
        <Button onPress={showAll}>Show the list for every meal</Button>
      </>
    );
  }
  return (
    <>
      <Choices
        label="Buy for meals up to and including"
        options={days}
        selected={to}
        onSelect={setTo}
      />
      <Card rows label="The meals this is for">
        <Rows>
          {meals.map((meal) => (
            <LinkRow key={meal.href} {...meal} />
          ))}
        </Rows>
      </Card>
    </>
  );
}

function List({ shopping }: { shopping: WeekShopping }) {
  const { view, buying } = shopping;
  return (
    <LoadedView state={view}>
      {(ready) => (
        <>
          <ShoppingGroups view={ready} buying={buying} />
          <SpareCard spare={ready.spare} buying={buying} />
          <SendCard view={ready} buying={buying} />
        </>
      )}
    </LoadedView>
  );
}

/** One list for every meal: the same food is one line, which says what it is for. */
export function WeekShoppingView({ shopping }: { shopping: WeekShopping }) {
  return (
    <>
      <SectionTitle>Shopping</SectionTitle>
      <Caption>
        One list for every meal planned. The same food is one line, and says which meals it is for.
      </Caption>
      {shopping.days.length > 0 && <For shopping={shopping} />}
      <List shopping={shopping} />
    </>
  );
}
