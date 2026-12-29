import { RecipeActions } from '../components/recipe-actions.tsx';
import { CookedBox } from '../components/cooked-box.tsx';
import { CookedLine } from '../components/cooked-line.tsx';
import { Notice } from '../components/notice.tsx';
import { useCooked } from '../library/use-cooked.ts';
import { useFiling } from '../library/use-filing.ts';
import { useLoaded } from '../loading/use-loaded.ts';
import type { NamedRecipe } from './actions-place.ts';
import { ServicesContext, useServices, useStore, type Services } from '../services.ts';

function Actions({ recipe }: { recipe: NamedRecipe }) {
  const catalogue = useLoaded(useServices().loadCatalogue);
  return (
    <>
      <CookedLine recipe={recipe} on={useCooked(catalogue)} />
      <RecipeActions recipe={recipe} filing={useFiling(catalogue)} />
      {catalogue.state.kind === 'failed' && <Notice>{catalogue.state.text}</Notice>}
    </>
  );
}

/** Anyone else has no use for the catalogue, so it is not fetched. */
function ForSignedIn({ recipe }: { recipe: NamedRecipe }) {
  const token = useStore(useServices().session.token);
  if (token === null) return <CookedBox cooked={recipe.cooked} madeUp={recipe.madeUp} />;
  return <Actions recipe={recipe} />;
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
      <ForSignedIn recipe={recipe} />
    </ServicesContext.Provider>
  );
}
