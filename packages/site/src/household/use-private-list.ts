import { useCallback, useMemo, useState } from 'preact/hooks';
import { ApiFailure } from '../api/client.ts';
import type { PrivateList } from '../api/private-lists.ts';
import { EditQueue, type Drawn, type Revised } from '../loading/edit-queue.ts';
import { problemText } from '../loading/problem-text.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';

export interface EditedList<T> {
  state: Loaded<Drawn<T>>;
  saving: boolean;
  problem: string | null;
  /** Saves the whole list as changed. Answers whether it was saved. */
  save: (change: (value: T) => T) => Promise<boolean>;
  reload: () => void;
}

/** A private list, saved as each change is made. */
export function usePrivateList<T>(list: PrivateList<T>): EditedList<T> {
  const { api } = useServices();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const queue = useMemo(
    () => new EditQueue((next: Revised<T>) => list.write(api, next)),
    [api, list],
  );
  const load = useCallback(async () => queue.read(await list.read(api)), [api, list, queue]);
  const { state, set, reload } = useLoaded(load);

  const save = async (change: (value: T) => T): Promise<boolean> => {
    if (state.kind !== 'ready') return false;
    setSaving(true);
    setProblem(null);
    try {
      return await queue.add(change, set);
    } catch (error) {
      setProblem(problemText(error));
      if (error instanceof ApiFailure && error.code === 'conflict') reload();
      return false;
    } finally {
      setSaving(!queue.isIdle);
    }
  };
  return { state, saving, problem, save, reload };
}
