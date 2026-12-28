import { useCallback, useState } from 'preact/hooks';
import { getHousehold } from '../api/household.ts';
import { recipesPath } from '../library/filters.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useServices, useStore } from '../services.ts';
import { toHomeView, type HomeView } from './home-view.ts';

export interface HomePage {
  view: Loaded<HomeView>;
  text: string;
  setText: (text: string) => void;
  search: () => void;
}

export function useHomePage(): HomePage {
  const { api, session, loadCatalogue } = useServices();
  const signedIn = useStore(session.token) !== null;
  const [text, setText] = useState('');

  const load = useCallback(async () => {
    const [catalogue, household] = await Promise.all([
      loadCatalogue(),
      signedIn ? getHousehold(api) : null,
    ]);
    return toHomeView(catalogue, household, Date.now());
  }, [api, loadCatalogue, signedIn]);

  return {
    view: useLoaded(load).state,
    text,
    setText,
    search: () => location.assign(recipesPath({ text: text.trim() })),
  };
}
