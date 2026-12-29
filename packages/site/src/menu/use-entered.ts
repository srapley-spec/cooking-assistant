import type { SavedPlan } from '@cooking-assistant/core';
import { useCallback, useRef, useState } from 'preact/hooks';
import { useServices } from '../services.ts';
import type { Entered } from './kept-drafts.ts';
import type { MealDraft } from './meal-draft.ts';

export interface EnteredDraft {
  /** What was changed here and is not saved, or null to show the meal as it was saved. */
  edited: MealDraft | null;
  /** Something to know about what was entered here before. */
  notice: string | null;
  change: (draft: MealDraft) => void;
  /** One part of the meal was saved. The rest may still fail, so what was entered is kept. */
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
  // Saving gives a new meal an id of its own, and a save in progress must see that at once.
  const key = useRef({ menu, plan });
  const [before] = useState(() => drafts.read(key.current));
  const [entered, setEntered] = useState<Entered | null>(before);

  const isOutOfDate = isLoaded && entered !== null && entered.revision !== revisionOf(saved);
  const isKept = entered !== null && entered === before;
  return {
    edited: isOutOfDate ? null : (entered?.draft ?? null),
    notice: isOutOfDate ? OUT_OF_DATE : isKept ? KEPT : null,
    change: (draft) => {
      const now = { draft, revision: revisionOf(saved) };
      setEntered(now);
      drafts.write(key.current, now);
    },
    savedAs: ({ plan: { id }, revision }) => {
      const from = key.current;
      key.current = { menu, plan: id };
      if (!entered) return;
      const now = { ...entered, revision };
      setEntered(now);
      drafts.move(from, key.current, now);
    },
    forget: useCallback(() => {
      drafts.forget(key.current);
      setEntered(null);
    }, [drafts]),
  };
}
