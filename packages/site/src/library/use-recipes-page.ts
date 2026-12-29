import { useMemo, useRef, useState } from 'preact/hooks';
import { useDetailFits } from '../components/use-detail-fits.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';
import settings from '../config/recipes.json';
import { layoutShown, readFilters, recipesPath, startAgain, type Filters } from './filters.ts';
import { useCooked, type RecipeCooked } from './use-cooked.ts';
import { useFiling, type RecipeFiling } from './use-filing.ts';
import { toRecipesView, type RecipesView } from './recipes-view.ts';

export interface RecipesPage {
  filters: Filters;
  change: (over: Partial<Filters>) => void;
  view: Loaded<RecipesView>;
  /** True once, straight after Cards is chosen here: the cards are to come to the top. */
  cardsArrive: () => boolean;
  filing: RecipeFiling | null;
  cooked: RecipeCooked | null;
}

export function useRecipesPage(): RecipesPage {
  const { address, loadCatalogue, keep } = useServices();
  /** List or cards, as last chosen on this device. What the address says comes first. */
  const lastLayout = useMemo(() => keep<unknown>(settings.layoutKey), [keep]);
  const catalogue = useLoaded(loadCatalogue);
  const { state } = catalogue;
  /** As the address has it. It names a layout only once somebody has chosen one on this page. */
  const [asked, setAsked] = useState(() => readFilters(address.search));
  const filters = useMemo(
    (): Filters => ({ ...asked, layout: layoutShown(asked.layout, lastLayout.read()) }),
    [asked, lastLayout],
  );
  const justChoseCards = useRef(false);
  const cardsArrive = () => {
    const arrives = justChoseCards.current;
    justChoseCards.current = false;
    return arrives;
  };
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const detailFits = useDetailFits();

  /** The address is replaced, not added to, so Back leaves the screen rather than undoing letters. */
  const change = (over: Partial<Filters>) => {
    const next = { ...asked, ...startAgain(filters, over), ...over };
    if (over.layout) lastLayout.write(over.layout);
    justChoseCards.current = over.layout === 'cards';
    address.note(recipesPath(next));
    setAsked(next);
  };

  /** So that a card filed out of what is being shown stays where it was until somebody moves. */
  const cardsDrawn = useRef<readonly string[]>([]);
  const view = useMemo((): Loaded<RecipesView> => {
    if (state.kind !== 'ready') return state;
    const value = toRecipesView(state.value, filters, {
      openRecipe: detailFits && filters.layout !== 'cards' ? (open) => change({ open }) : undefined,
      folds,
      fold: (course, open) => setFolds((held) => ({ ...held, [course]: open })),
      cardsBefore: cardsDrawn.current,
    });
    cardsDrawn.current = value.cards?.slides.map(({ id }) => id) ?? [];
    return { kind: 'ready', value };
  }, [state, filters, folds, detailFits]);

  const cooked = useCooked(catalogue);
  return {
    ...{ filters, change, view, cardsArrive, filing: useFiling(catalogue) },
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
