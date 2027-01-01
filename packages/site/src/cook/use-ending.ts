import { useServices } from '../services.ts';
import { afterDeleting, cookedPath } from '../routes.ts';
import { isMeal } from './cook-notice.ts';
import type { LiveCookControl } from './use-live-cook.ts';

export interface Ending {
  /** Ends the cook and keeps it. A meal then opens as saved; prep has nothing more to show. */
  finish: () => void;
  /** Ends the cook and takes it out of the app. Home then offers to put it back. */
  discard: () => void;
}

/** The two ways a cook ends. Neither asks anything more of the person. */
export function useEnding({ live, change, leave }: LiveCookControl): Ending {
  const { api, address } = useServices();
  const { cook } = live;

  async function finish(): Promise<void> {
    if (!cook) return;
    const saved = await change((id) => api.finishCook(id));
    if (saved && isMeal(cook)) address.go(cookedPath(cook.id));
  }

  async function discard(): Promise<void> {
    if (!cook) return;
    if (await leave((id) => api.deleteCook(id))) address.replace(afterDeleting(cook.id));
  }

  return { finish: () => void finish(), discard: () => void discard() };
}
