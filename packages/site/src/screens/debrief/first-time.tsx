import { isMadeUp, type Recipe } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { CookedLine } from '../../components/cooked-line.tsx';
import { Section } from '../../components/layout.tsx';
import { Label, SectionTitle } from '../../components/text.tsx';
import type { Catalogue } from '../../catalogue/catalogue.ts';
import { useCooked, type RecipeCooked } from '../../library/use-cooked.ts';
import { useLoaded } from '../../loading/use-loaded.ts';
import { useServices } from '../../services.ts';

interface NewDishesProps {
  dishes: string[];
  books: Catalogue;
  on: RecipeCooked | null;
}

function NewDishes({ dishes, books, on }: NewDishesProps) {
  /** Those not cooked when this opened. One just marked stays, with its Undo. */
  const [shown] = useState<Recipe[]>(() =>
    dishes.flatMap((id) => (books.recipes[id]?.untested ? [books.recipes[id]] : [])),
  );
  if (shown.length === 0) return null;
  return (
    <Section>
      <SectionTitle>Made for the first time?</SectionTitle>
      {shown.map((recipe) => (
        <div key={recipe.id}>
          <Label>{recipe.name}</Label>
          <CookedLine recipe={{ id: recipe.id, cooked: false, madeUp: isMadeUp(recipe) }} on={on} />
        </div>
      ))}
    </Section>
  );
}

/** Ending a cook marks nothing by itself, because a recipe is public. This is where to say so. */
export function FirstTime({ dishes }: { dishes: string[] }) {
  const catalogue = useLoaded(useServices().loadCatalogue);
  const on = useCooked(catalogue);
  if (catalogue.state.kind !== 'ready') return null;
  return <NewDishes dishes={dishes} books={catalogue.state.value} on={on} />;
}
