import type { Kitchen } from '@cooking-assistant/core';
import { useContext, useEffect, useState } from 'preact/hooks';
import type { ApiClient } from '../api/client.ts';
import { kitchenList } from '../api/private-lists.ts';
import { ServicesContext } from '../services.ts';

/** Asked for once, because several recipes can be drawn on one page. */
const asked = new WeakMap<ApiClient, Promise<Kitchen | null>>();

function homeKitchen(api: ApiClient): Promise<Kitchen | null> {
  const before = asked.get(api);
  if (before) return before;
  const answer = kitchenList.read(api).then(
    ({ value }) => value,
    () => {
      asked.delete(api);
      return null;
    },
  );
  asked.set(api, answer);
  return answer;
}

/**
 * The kitchen's own list, or null: until it comes, if it cannot be had, for anybody not signed in,
 * and where a page is built. A recipe is complete without it, so a failure is not shown.
 */
export function useHomeKitchen(): Kitchen | null {
  const services = useContext(ServicesContext);
  const [kitchen, setKitchen] = useState<Kitchen | null>(null);
  useEffect(() => {
    if (!services || services.session.token.value === null) return undefined;
    let wanted = true;
    void homeKitchen(services.api).then((value) => wanted && setKitchen(value));
    return () => {
      wanted = false;
    };
  }, [services]);
  return kitchen;
}
