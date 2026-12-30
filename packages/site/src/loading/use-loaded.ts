/** Something a screen has to fetch: still coming, not coming, or here. */
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { problemText, type ProblemWords } from './problem-text.ts';

export type Loaded<T> =
  | { kind: 'loading' }
  | { kind: 'failed'; text: string; retry: () => void }
  | { kind: 'ready'; value: T };

export interface Loading<T> {
  state: Loaded<T>;
  /** Puts in a newer value, such as the answer to a save. */
  set: (value: T) => void;
  /** Changes the value that is here. Does nothing until there is one. */
  change: (to: (value: T) => T) => void;
  reload: () => void;
  /** With `keep`: why asking again failed, while the value from before is still here. */
  problem: string | null;
}

/**
 * `load` must keep its identity between draws, or it is fetched again: wrap it in useCallback.
 * With `keep`, a reload that fails leaves the old value and says so in `problem`, for a screen where
 * people type. The screen must then show `problem`. `words` must keep their identity too.
 */
export function useLoaded<T>(
  load: () => Promise<T>,
  { keep = false, words }: { keep?: boolean; words?: ProblemWords } = {},
): Loading<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Loaded<T>>({ kind: 'loading' });
  const [problem, setProblem] = useState<string | null>(null);
  const loadedBy = useRef<() => Promise<T>>(null);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let wanted = true;
    load().then(
      (value) => {
        if (!wanted) return;
        loadedBy.current = load;
        setProblem(null);
        setState({ kind: 'ready', value });
      },
      (error: unknown) => {
        if (!wanted) return;
        const text = problemText(error, words);
        // The same thing asked for again: what is on the screen, and being typed there, stays.
        if (keep && loadedBy.current === load) setProblem(text);
        else setState({ kind: 'failed', text, retry: reload });
      },
    );
    return () => {
      wanted = false;
    };
  }, [load, attempt, reload, keep, words]);

  const set = useCallback((value: T) => setState({ kind: 'ready', value }), []);
  const change = useCallback(
    (to: (value: T) => T) =>
      setState((was) => (was.kind === 'ready' ? { kind: 'ready', value: to(was.value) } : was)),
    [],
  );
  return { state, set, change, reload, problem };
}

/** What is here, or null while it is not. */
export const whenReady = <T>(state: Loaded<T>): T | null =>
  state.kind === 'ready' ? state.value : null;

/** Two things a screen needs together: both, or what is still in the way. */
export function both<A, B>(one: Loaded<A>, other: Loaded<B>): Loaded<[A, B]> {
  if (one.kind !== 'ready') return one;
  if (other.kind !== 'ready') return other;
  return { kind: 'ready', value: [one.value, other.value] };
}
