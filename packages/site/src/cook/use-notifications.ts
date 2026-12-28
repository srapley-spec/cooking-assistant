import { useEffect, useState } from 'preact/hooks';
import type { PlatformInfo } from '../platform/index.ts';
import { useServices } from '../services.ts';

export interface Notifications {
  /** `ask` while the person has not been asked, `denied` once they have refused. */
  state: 'ask' | 'denied' | 'settled';
  allow: () => void;
}

const STATES: Record<PlatformInfo['notifications'], Notifications['state']> = {
  'not-asked': 'ask',
  denied: 'denied',
  allowed: 'settled',
  // A plain browser cannot notify, and there is nothing the person can do about it here.
  unavailable: 'settled',
};

/** Whether this device can notify when it is locked, and how to let it. */
export function useNotifications(): Notifications {
  const { api, platform } = useServices();
  const [permission, setPermission] = useState<PlatformInfo['notifications']>('unavailable');

  useEffect(() => {
    void platform.info().then(({ notifications }) => setPermission(notifications));
  }, [platform]);

  // Apple can give a device a new address at any time, so it is sent on every visit.
  useEffect(() => {
    if (permission !== 'allowed') return;
    void platform.registerForPush().then(async (outcome) => {
      if (outcome.ok) await api.registerPush(outcome.value).catch(() => undefined);
    });
  }, [api, platform, permission]);

  return {
    state: STATES[permission],
    allow: () =>
      void platform.requestNotificationPermission().then((outcome) => {
        if (outcome.ok) setPermission(outcome.value.state);
      }),
  };
}
