import type { CookState } from '@cooking-assistant/core';
import { useEffect, useMemo } from 'preact/hooks';
import type { ScheduledAlert } from '../platform/index.ts';
import { useServices } from '../services.ts';
import { AlertSpeaker } from './alert-speaker.ts';

/**
 * Changes when an alert is added, dealt with, reworded or moved. Not when one falls due: replacing
 * the list at that moment could take away the very alert that is about to sound.
 */
export const alertsKey = ({ alerts }: Pick<CookState, 'alerts'>): string =>
  JSON.stringify(alerts.map(({ id, text }) => [id, text]));

/** The alerts still to come, as the device schedules them. */
export function toSchedule({
  alerts,
  now,
  rules,
}: Pick<CookState, 'alerts' | 'now' | 'rules'>): ScheduledAlert[] {
  return alerts
    .filter(({ due }) => Date.parse(due) > Date.parse(now))
    .map(({ id, text, due }) => {
      return { alertId: id, at: due, title: rules.alerts.title, body: text, speak: text };
    });
}

/**
 * Gets every alert announced while a cook runs. The iPhone and iPad app is given the list and
 * does it all itself, locked or not. Any other browser speaks while its page is open. Neither
 * needs a signal, and both know at once about a mark made here.
 */
export function useAlerts(shown: CookState | null): void {
  const { api, platform } = useServices();
  const speaker = useMemo(() => new AlertSpeaker(platform, api), [platform, api]);
  const cook = shown?.finished ? null : shown;
  const key = cook && alertsKey(cook);

  useEffect(() => {
    if (platform.speaksScheduledAlerts && cook) {
      void platform.scheduleAlerts(cook.id, toSchedule(cook));
    }
  }, [platform, cook?.id, key]);

  useEffect(() => {
    if (!platform.speaksScheduledAlerts && cook) speaker.hear(cook);
  }, [platform, speaker, cook]);
}
