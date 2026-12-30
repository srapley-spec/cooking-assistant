import { useEffect, useRef, useState } from 'preact/hooks';
import settings from '../config/photos.json';

/** Whether something has come near enough to the screen to be worth fetching. Once it has, it stays so. */
export function useInSight<E extends Element>() {
  const place = useRef<E>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !place.current) return undefined;
    const watcher = new IntersectionObserver(
      (changes) => {
        if (changes.some(({ isIntersecting }) => isIntersecting)) setSeen(true);
      },
      { rootMargin: settings.fetchWithin },
    );
    watcher.observe(place.current);
    return () => watcher.disconnect();
  }, [seen]);
  return { place, seen };
}
