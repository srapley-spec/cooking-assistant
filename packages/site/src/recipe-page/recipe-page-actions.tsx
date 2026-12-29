import { RecipeActions } from '../components/recipe-actions.tsx';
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
      <RecipeActions recipe={recipe} filing={useFiling(catalogue)} cooked={useCooked(catalogue)} />
      {catalogue.state.kind === 'failed' && <Notice>{catalogue.state.text}</Notice>}
    </>
  );
}

/** Anyone else has no use for the catalogue, so it is not fetched. */
function ForSignedIn({ recipe }: { recipe: NamedRecipe }) {
  const token = useStore(useServices().session.token);
  return token === null ? null : <Actions recipe={recipe} />;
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
