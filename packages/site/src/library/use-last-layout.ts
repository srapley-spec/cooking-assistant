import settings from '../config/recipes.json';
import { useKept } from '../live/use-kept.ts';
import { layoutShown, type Layout } from './filters.ts';

export interface LastLayout {
  layout: Layout;
  choose: (layout: Layout) => void;
}

const lastShown = (kept: unknown): Layout => layoutShown(undefined, kept);

/** List or cards, as last chosen on this device. Every screen that shows or changes it uses this. */
export function useLastLayout(): LastLayout {
  const [layout, choose] = useKept(settings.layoutKey, lastShown);
  return { layout, choose };
}
