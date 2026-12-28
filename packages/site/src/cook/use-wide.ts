import { useEffect, useState } from 'preact/hooks';
import cookConfig from '../config/cook.json';

/** True where there is room for a list beside its detail: an iPad either way up, or a laptop. */
export function useWide(): boolean {
  const [query] = useState(() => matchMedia(`(min-width: ${cookConfig.wideFrom}px)`));
  const [wide, setWide] = useState(query.matches);
  useEffect(() => {
    const follow = () => setWide(query.matches);
    query.addEventListener('change', follow);
    return () => query.removeEventListener('change', follow);
  }, [query]);
  return wide;
}
