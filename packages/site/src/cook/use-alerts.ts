import type { CookState } from '@cooking-assistant/core';
import { useEffect, useMemo } from 'preact/hooks';
import { useServices } from '../services.ts';
import { AlertSpeaker } from './alert-speaker.ts';

/** Changes when an alert is added, dealt with or moved to another time. */
const alertsKey = (cook: CookState | null): string =>
  cook && !cook.finished ? cook.alerts.map(({ id }) => id).join() : '';

/**
 * Gets every alert announced while a cook runs. The iPhone and iPad app is given the list and
 * does it all itself, locked or not. Any other browser speaks while its page is open.
 */
export function useAlerts(cook: CookState | null): void {
  const { api, platform } = useServices();
  const speaker = useMemo(() => new AlertSpeaker(platform, api), [platform, api]);
  const key = alertsKey(cook);
  const id = cook?.id;

  useEffect(() => {
    if (!platform.speaksScheduledAlerts || id === undefined || key === '') return;
    // With no signal the device keeps the list it has.
    void api.deviceAlerts().then(
      (alerts) => platform.scheduleAlerts(id, alerts),
      () => undefined,
    );
  }, [api, platform, id, key]);

  useEffect(() => {
    if (!platform.speaksScheduledAlerts && cook && !cook.finished) speaker.hear(cook);
  }, [platform, speaker, cook]);
}
