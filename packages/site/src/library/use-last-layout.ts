import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import settings from '../config/recipes.json';
import { useServices } from '../services.ts';
import { layoutShown, type Layout } from './filters.ts';

export interface LastLayout {
  layout: Layout;
  choose: (layout: Layout) => void;
}

/** When it may have been chosen elsewhere: on a page gone back to as it was left, or in another tab. */
const MOMENTS = ['pageshow', 'storage'] as const;

/** List or cards, as last chosen on this device. Every screen that shows or changes it uses this. */
export function useLastLayout(): LastLayout {
  const { keep } = useServices();
  const kept = useMemo(() => keep<unknown>(settings.layoutKey), [keep]);
  const [layout, setLayout] = useState(() => layoutShown(undefined, kept.read()));

  useEffect(() => {
    const readAgain = ({ type, persisted }: Event & { persisted?: boolean }) => {
      // The page has only just read it, unless it was brought back as it was left.
      if (type === 'pageshow' && !persisted) return;
      setLayout(layoutShown(undefined, kept.read()));
    };
    for (const moment of MOMENTS) addEventListener(moment, readAgain);
    return () => {
      for (const moment of MOMENTS) removeEventListener(moment, readAgain);
    };
  }, [kept]);

  const choose = useCallback(
    (chosen: Layout) => {
      kept.write(chosen);
      setLayout(chosen);
    },
    [kept],
  );
  return { layout, choose };
}
