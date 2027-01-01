import { isMadeUp, type Recipe } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { CookedLine } from '../../components/cooked-line.tsx';
import { Label } from '../../components/text.tsx';
import type { Catalogue } from '../../catalogue/catalogue.ts';
import { useCooked, type RecipeCooked } from '../../library/use-cooked.ts';
import { useLoaded } from '../../loading/use-loaded.ts';
import { useServices } from '../../services.ts';
import { Part, holding } from './part.tsx';

interface NewDishesProps {
  dishes: string[];
  books: Catalogue;
  on: RecipeCooked;
}

function NewDishes({ dishes, books, on }: NewDishesProps) {
  /** Those not cooked when this opened. One just marked stays, with its Undo. */
  const [shown] = useState<Recipe[]>(() =>
    dishes.flatMap((id) => (books.recipes[id]?.untested ? [books.recipes[id]] : [])),
  );
  if (shown.length === 0) return null;
  return (
    <Part title="Made for the first time?" holds={holding(shown.length, 'dish', 'dishes')}>
      {shown.map((recipe) => (
        <div key={recipe.id}>
          <Label>{recipe.name}</Label>
          <CookedLine recipe={{ id: recipe.id, madeUp: isMadeUp(recipe) }} on={on} />
        </div>
      ))}
    </Part>
  );
}

/** Ending a cook marks what had a step ticked. This asks about the rest, which may have been made too. */
export function FirstTime({ dishes }: { dishes: string[] }) {
  const catalogue = useLoaded(useServices().loadCatalogue);
  const on = useCooked(catalogue);
  if (catalogue.state.kind !== 'ready' || !on) return null;
  return <NewDishes dishes={dishes} books={catalogue.state.value} on={on} />;
}
