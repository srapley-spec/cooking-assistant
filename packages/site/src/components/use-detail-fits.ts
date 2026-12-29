import { useEffect, useState } from 'preact/hooks';

/** An iPad on its side. Below this a list and its detail are two screens. */
const DETAIL_FITS = '(min-width: 1000px)';

/** Whether there is room for a detail beside its list. Follows the screen as it is turned. */
export function useDetailFits(): boolean {
  const [fits, setFits] = useState(() => matchMedia(DETAIL_FITS).matches);
  useEffect(() => {
    const query = matchMedia(DETAIL_FITS);
    const update = () => setFits(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return fits;
}
