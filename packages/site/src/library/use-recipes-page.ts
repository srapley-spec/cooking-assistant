import { useMemo, useState } from 'preact/hooks';
import { useDetailFits } from '../components/use-detail-fits.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';
import { readFilters, recipesPath, type Filters } from './filters.ts';
import { useCooked, type RecipeCooked } from './use-cooked.ts';
import { useFiling, type RecipeFiling } from './use-filing.ts';
import { toRecipesView, type RecipesView } from './recipes-view.ts';

export interface RecipesPage {
  filters: Filters;
  change: (over: Partial<Filters>) => void;
  view: Loaded<RecipesView>;
  filing: RecipeFiling | null;
  cooked: RecipeCooked | null;
}

export function useRecipesPage(): RecipesPage {
  const { address, loadCatalogue } = useServices();
  const catalogue = useLoaded(loadCatalogue);
  const { state } = catalogue;
  const [filters, setFilters] = useState(() => readFilters(address.search));
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const detailFits = useDetailFits();

  /** The address is replaced, not added to, so Back leaves the screen rather than undoing letters. */
  const change = (over: Partial<Filters>) => {
    const next = { ...filters, ...over };
    address.note(recipesPath(next));
    setFilters(next);
  };

  const view = useMemo((): Loaded<RecipesView> => {
    if (state.kind !== 'ready') return state;
    const value = toRecipesView(state.value, filters, {
      openRecipe: detailFits ? (open) => change({ open }) : undefined,
      folds,
      fold: (course, open) => setFolds((held) => ({ ...held, [course]: open })),
    });
    return { kind: 'ready', value };
  }, [state, filters, folds, detailFits]);

  const cooked = useCooked(catalogue);
  return {
    ...{ filters, change, view, filing: useFiling(catalogue) },
    cooked: cooked && {
      ...cooked,
      /** It may no longer be in the list, but it stays open, so that Undo is still there. */
      cooked(id) {
        change({ open: id });
        return cooked.cooked(id);
      },
    },
  };
}
