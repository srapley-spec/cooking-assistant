/** Tells the device whether a cook is under way, so that it keeps awake and holds the alerts. */
import { useEffect } from 'preact/hooks';
import type { LiveCook } from '../live/cook-connection.ts';
import { useServices } from '../services.ts';

/**
 * Null while the Worker has not said. In the app "no" also clears the alerts still to come, and they
 * matter most when the Worker cannot be reached.
 */
export function cookActive({ link, cook }: LiveCook): boolean | null {
  if (cook && !cook.finished) return true;
  return link === 'connecting' || link === 'lost' ? null : false;
}

export function useCookActive(live: LiveCook): void {
  const { platform } = useServices();
  const active = cookActive(live);
  useEffect(() => {
    if (active !== null) void platform.setCookActive(active);
  }, [platform, active]);
}
