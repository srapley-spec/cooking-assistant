import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { useServices } from '../services.ts';

/** When it may have been chosen elsewhere: on a page gone back to as it was left, or in another tab. */
const MOMENTS = ['pageshow', 'storage'] as const;

/**
 * A choice this device remembers, and how to make it. `understand` turns whatever was kept, or
 * null, into a choice. Give it a function that stays the same from one drawing to the next.
 */
export function useKept<T>(
  key: string,
  understand: (kept: unknown) => T,
): [choice: T, choose: (choice: T) => void] {
  const { keep } = useServices();
  const kept = useMemo(() => keep<unknown>(key), [keep, key]);
  const [choice, setChoice] = useState(() => understand(kept.read()));

  useEffect(() => {
    const readAgain = ({ type, persisted }: Event & { persisted?: boolean }) => {
      // The page has only just read it, unless it was brought back as it was left.
      if (type === 'pageshow' && !persisted) return;
      setChoice(() => understand(kept.read()));
    };
    for (const moment of MOMENTS) addEventListener(moment, readAgain);
    return () => {
      for (const moment of MOMENTS) removeEventListener(moment, readAgain);
    };
  }, [kept, understand]);

  const choose = useCallback(
    (chosen: T) => {
      kept.write(chosen);
      setChoice(() => chosen);
    },
    [kept],
  );
  return [choice, choose];
}
