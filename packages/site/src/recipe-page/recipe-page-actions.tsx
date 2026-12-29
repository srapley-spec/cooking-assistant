import { RecipeActions } from '../components/recipe-actions.tsx';
import { Notice } from '../components/notice.tsx';
import { useFiling } from '../library/use-filing.ts';
import { useLoaded } from '../loading/use-loaded.ts';
import type { NamedRecipe } from './actions-place.ts';
import { ServicesContext, useServices, type Services } from '../services.ts';

function Actions({ recipe }: { recipe: NamedRecipe }) {
  const catalogue = useLoaded(useServices().loadCatalogue);
  return (
    <>
      <RecipeActions recipe={recipe} filing={useFiling(catalogue)} />
      {catalogue.state.kind === 'failed' && <Notice>{catalogue.state.text}</Notice>}
    </>
  );
}

/** The part of a recipe's own page that needs a script, and somebody signed in. */
export function RecipePageActions({
  services,
  recipe,
}: {
  services: Services;
  recipe: NamedRecipe;
}) {
  return (
    <ServicesContext.Provider value={services}>
      <Actions recipe={recipe} />
    </ServicesContext.Provider>
  );
}
