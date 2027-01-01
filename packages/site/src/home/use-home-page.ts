import { useCallback, useEffect, useState } from 'preact/hooks';
import { getHousehold } from '../api/household.ts';
import { formatDay } from '../format/time.ts';
import { recipesPath } from '../library/filters.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { cookedPath, ROUTES } from '../routes.ts';
import { useServices, useStore } from '../services.ts';
import { toHomeView, type HomeView } from './home-view.ts';

export interface HomePage {
  today: string;
  signedIn: boolean;
  view: Loaded<HomeView>;
  text: string;
  setText: (text: string) => void;
  search: () => void;
  /** Set just after a cook was deleted, to put it back. */
  undo: { text: string; back: () => void } | null;
  saving: boolean;
  problem: string | null;
}

/** The cook that was deleted on the way here, which the address names. */
const deletedIn = (search: string): string | null => new URLSearchParams(search).get('deleted');

export function useHomePage(): HomePage {
  const { api, session, address, loadCatalogue } = useServices();
  const signedIn = useStore(session.token) !== null;
  const [text, setText] = useState('');
  const [deleted] = useState(() => deletedIn(address.search));
  const { saving, problem, run } = useSaving();
  // Opening Home again later must not offer it again.
  useEffect(() => {
    if (deleted !== null) address.note(ROUTES.home);
  }, [address, deleted]);

  const load = useCallback(async () => {
    const [catalogue, household] = await Promise.all([
      loadCatalogue(),
      signedIn ? getHousehold(api) : null,
    ]);
    return toHomeView(catalogue, household, Date.now());
  }, [api, loadCatalogue, signedIn]);

  /** It comes back as a meal that has ended, so that is where the person is taken. */
  async function putBack(cook: string): Promise<void> {
    if (await run(() => api.restoreCook(cook))) address.go(cookedPath(cook));
  }

  return {
    today: formatDay(Date.now()),
    signedIn,
    view: useLoaded(load).state,
    text,
    setText,
    search: () => address.go(recipesPath({ text: text.trim() })),
    undo: deleted === null ? null : { text: 'Cook deleted.', back: () => void putBack(deleted) },
    saving,
    problem,
  };
}
