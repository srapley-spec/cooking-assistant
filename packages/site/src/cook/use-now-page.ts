import { toNowView, type NowView } from './now-view.ts';
import { useLiveCook } from './use-live-cook.ts';

interface Marked {
  id: string;
  text: string;
}

export interface NowPage {
  view: NowView;
  /** Set when the last tap was not saved. */
  problem: string | null;
  done: (step: Marked) => void;
  /** The step this device marked last, which it can take back. */
  lastDone: Marked | null;
  undo: () => void;
}

export function useNowPage(): NowPage {
  const { live, waiting, problem, mark, lastDone } = useLiveCook();
  return {
    view: toNowView(live, waiting),
    problem,
    done: (step) => mark(step, 'done'),
    lastDone,
    undo: () => {
      if (lastDone) mark(lastDone, 'undo');
    },
  };
}
