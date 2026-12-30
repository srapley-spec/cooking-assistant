import { useMemo, useRef, useState } from 'preact/hooks';
import { useDetailFits } from '../components/use-detail-fits.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { useLoaded, whenReady, type Loaded } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';
import { layoutShown, readFilters, recipesPath, startAgain, type Filters } from './filters.ts';
import { useCooked, type RecipeCooked } from './use-cooked.ts';
import { useDishPictures, type DishPictures } from './use-dish-pictures.ts';
import { useFiling, type RecipeFiling } from './use-filing.ts';
import { useLastLayout } from './use-last-layout.ts';
import { toRecipesView, type RecipesView } from './recipes-view.ts';

export interface RecipesPage {
  filters: Filters;
  change: (over: Partial<Filters>) => void;
  view: Loaded<RecipesView>;
  /** True once, straight after Cards is chosen here: the cards are to come to the top. */
  cardsArrive: () => boolean;
  filing: RecipeFiling | null;
  cooked: RecipeCooked | null;
  /** Null until it is here. */
  catalogue: Catalogue | null;
  pictures: DishPictures | null;
}

export function useRecipesPage(): RecipesPage {
  const { address, loadCatalogue } = useServices();
  /** What the address says comes first. */
  const last = useLastLayout();
  const catalogue = useLoaded(loadCatalogue);
  const { state } = catalogue;
  /** As the address has it. It names a layout only in a link that asked for one. */
  const [asked, setAsked] = useState(() => readFilters(address.search));
  const filters = useMemo(
    (): Filters => ({ ...asked, layout: layoutShown(asked.layout, last.layout) }),
    [asked, last.layout],
  );
  const justChoseCards = useRef(false);
  const cardsArrive = () => {
    const arrives = justChoseCards.current;
    justChoseCards.current = false;
    return arrives;
  };
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const detailFits = useDetailFits();

  /**
   * The address is replaced, not added to, so Back leaves the screen rather than undoing letters.
   * List or cards, once chosen, is kept by the device and not in the address, so that it can be
   * changed on another screen and Back shows it as last chosen.
   */
  const change = (over: Partial<Filters>) => {
    const next: Filters = { ...asked, ...startAgain(filters, over), ...over };
    if (over.layout) {
      next.layout = undefined;
      last.choose(over.layout);
    }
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
    catalogue: whenReady(state),
    pictures: useDishPictures(catalogue),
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
