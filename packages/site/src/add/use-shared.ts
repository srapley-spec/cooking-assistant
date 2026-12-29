import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { SharedThing } from '../platform/index.ts';
import { useServices } from '../services.ts';

export interface Shared {
  /** How many more were shared with the app and wait their turn. */
  waiting: number;
  /** Takes the next one, if there is one. */
  next: () => Promise<void>;
}

/** What was shared with the app, one at a time, and never over something already begun. */
export function useShared(inUse: boolean, fill: (thing: SharedThing) => Promise<void>): Shared {
  const { platform } = useServices();
  const [waiting, setWaiting] = useState(0);
  const latest = useRef({ inUse, fill });
  latest.current = { inUse, fill };
  const taking = useRef(false);

  const next = useCallback(async () => {
    if (taking.current) return;
    taking.current = true;
    const shared = await platform.takeShared();
    if (shared.ok) {
      setWaiting(shared.value.left);
      await latest.current.fill(shared.value);
    }
    taking.current = false;
  }, [platform]);

  useEffect(() => {
    const nextIfFree = () => void (latest.current.inUse || next());
    nextIfFree();
    return platform.on('share.received', nextIfFree);
  }, [platform, next]);

  return { waiting, next };
}
