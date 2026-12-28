/** Something a screen has to fetch: still coming, not coming, or here. */
import { useCallback, useEffect, useState } from 'preact/hooks';
import { problemText } from './problem-text.ts';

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
}

/** `load` must keep its identity between draws, or it is fetched again: wrap it in useCallback. */
export function useLoaded<T>(load: () => Promise<T>): Loading<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Loaded<T>>({ kind: 'loading' });
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let wanted = true;
    load().then(
      (value) => {
        if (wanted) setState({ kind: 'ready', value });
      },
      (error: unknown) => {
        if (wanted) setState({ kind: 'failed', text: problemText(error), retry: reload });
      },
    );
    return () => {
      wanted = false;
    };
  }, [load, attempt, reload]);

  const set = useCallback((value: T) => setState({ kind: 'ready', value }), []);
  const change = useCallback(
    (to: (value: T) => T) =>
      setState((was) => (was.kind === 'ready' ? { kind: 'ready', value: to(was.value) } : was)),
    [],
  );
  return { state, set, change, reload };
}

/** Two things a screen needs together: both, or what is still in the way. */
export function both<A, B>(one: Loaded<A>, other: Loaded<B>): Loaded<[A, B]> {
  if (one.kind !== 'ready') return one;
  if (other.kind !== 'ready') return other;
  return { kind: 'ready', value: [one.value, other.value] };
}
