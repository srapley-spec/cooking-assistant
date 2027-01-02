import { useState } from 'preact/hooks';
import type { ItemWords } from './edit-item.ts';
import type { CupboardChanges } from './use-cupboard-changes.ts';

/**
 * Adds what is typed in one form. The id is kept until it is saved, so that pressing again after an
 * answer was lost does not list the thing twice.
 */
export function useAdding(add: CupboardChanges['add']): (typed: ItemWords) => Promise<boolean> {
  const [id, setId] = useState(() => crypto.randomUUID());
  return async (typed) => {
    const isSaved = await add(id, typed);
    if (isSaved) setId(crypto.randomUUID());
    return isSaved;
  };
}
