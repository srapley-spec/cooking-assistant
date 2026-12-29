import type { SavedPlan } from '@cooking-assistant/core';
import { useCallback, useState } from 'preact/hooks';
import { useServices } from '../services.ts';
import type { Entered } from './kept-drafts.ts';
import type { MealDraft } from './meal-draft.ts';

export interface EnteredDraft {
  /** What was changed here and is not saved, or null to show the meal as it was saved. */
  edited: MealDraft | null;
  /** Something to know about what was entered here before. */
  notice: string | null;
  change: (draft: MealDraft) => void;
  /** The meal was saved with what was entered so far. */
  savedAs: (saved: SavedPlan) => void;
  forget: () => void;
}

const KEPT =
  'These are your choices from before. They are saved when you go on with a button below.';
const OUT_OF_DATE =
  'This meal was saved again after you made changes here, so your changes are not shown.';

const revisionOf = (saved: SavedPlan | undefined): number => saved?.revision ?? 0;

/** What is being typed for a meal. It stays on this device until it is saved. */
export function useEntered(
  menu: string,
  plan: string | undefined,
  { saved, isLoaded }: { saved: SavedPlan | undefined; isLoaded: boolean },
): EnteredDraft {
  const { drafts } = useServices();
  // The meal this visit began with. Saving gives a new meal an id of its own.
  const [key] = useState({ menu, plan });
  const [before] = useState(() => drafts.read(key));
  const [entered, setEntered] = useState<Entered | null>(before);

  const isOutOfDate = isLoaded && entered !== null && entered.revision !== revisionOf(saved);
  const isKept = entered !== null && entered === before;
  return {
    edited: isOutOfDate ? null : (entered?.draft ?? null),
    notice: isOutOfDate ? OUT_OF_DATE : isKept ? KEPT : null,
    change: (draft) => {
      const now = { draft, revision: revisionOf(saved) };
      setEntered(now);
      drafts.write(key, now);
    },
    savedAs: ({ revision }) => setEntered((was) => was && { ...was, revision }),
    forget: useCallback(() => {
      drafts.forget(key);
      setEntered(null);
    }, [drafts, key]),
  };
}
