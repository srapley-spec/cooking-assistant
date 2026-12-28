/** What a phone receives (docs/interfaces.md section 8). */
import { CONTRACT_VERSION } from '@cooking-assistant/core';

export interface AlertPush {
  alertId: string;
  title: string;
  body: string;
  speak: string | null;
}

export interface PushMessage {
  headers: Record<string, string>;
  payload: object;
}

/** An alert to show. The same id as the local notification, so iOS replaces and never doubles. */
export function alertPush(cook: string, { alertId, title, body, speak }: AlertPush): PushMessage {
  return {
    headers: { 'apns-push-type': 'alert', 'apns-priority': '10', 'apns-collapse-id': alertId },
    payload: {
      aps: {
        alert: { title, body },
        sound: 'default',
        'content-available': 1,
        'interruption-level': 'time-sensitive',
      },
      v: CONTRACT_VERSION,
      ...{ alertId, title, body, cook, speak },
    },
  };
}

/** Nothing to show: tells the app its schedule is out of date. */
export function refreshPush(cook: string): PushMessage {
  return {
    headers: { 'apns-push-type': 'background', 'apns-priority': '5' },
    payload: { aps: { 'content-available': 1 }, v: CONTRACT_VERSION, cook },
  };
}
