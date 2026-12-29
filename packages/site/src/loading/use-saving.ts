/** One save at a time, with what went wrong if it did. */
import { useCallback, useRef, useState } from 'preact/hooks';
import { ApiFailure } from '../api/client.ts';
import { problemText, type ProblemWords } from './problem-text.ts';

export interface Saving {
  saving: boolean;
  problem: string | null;
  /** Answers whether the work was done. Ignored while another save is on its way. */
  run: (work: () => Promise<void>, words?: ProblemWords) => Promise<boolean>;
}

/**
 * `onConflict` is called when someone else saved first, to fetch what they saved. `always` is used
 * for every save, and must keep its identity between draws: declare it outside the component.
 */
export function useSaving(onConflict?: () => void, always?: ProblemWords): Saving {
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const run = useCallback(
    async (work: () => Promise<void>, words?: ProblemWords) => {
      if (busy.current) return false;
      busy.current = true;
      setSaving(true);
      setProblem(null);
      try {
        await work();
        return true;
      } catch (error) {
        setProblem(problemText(error, { ...always, ...words }));
        if (error instanceof ApiFailure && error.code === 'conflict') onConflict?.();
        return false;
      } finally {
        busy.current = false;
        setSaving(false);
      }
    },
    [onConflict, always],
  );
  return { saving, problem, run };
}
