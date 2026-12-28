import { useCallback } from 'preact/hooks';
import type { PrivateList, Revised } from '../api/private-lists.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';

export interface EditedList<T> {
  state: Loaded<Revised<T>>;
  saving: boolean;
  problem: string | null;
  /** Saves the whole list as changed. Answers whether it was saved. */
  save: (change: (value: T) => T) => Promise<boolean>;
  reload: () => void;
}

/** A private list, saved as each change is made. */
export function usePrivateList<T>(list: PrivateList<T>): EditedList<T> {
  const { api } = useServices();
  const load = useCallback(() => list.read(api), [api, list]);
  const { state, set, reload } = useLoaded(load);
  const { saving, problem, run } = useSaving(reload);

  const save = async (change: (value: T) => T): Promise<boolean> => {
    if (state.kind !== 'ready') return false;
    const { revision, value } = state.value;
    return run(async () => set(await list.write(api, { revision, value: change(value) })));
  };
  return { state, saving, problem, save, reload };
}
