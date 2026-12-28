/** Sends what has to be announced to the phones and the house, once each. */
import { nudgeHouse } from '../adapters/house.ts';
import { pushToAll } from '../adapters/push/index.ts';
import { alertPush, refreshPush, type AlertPush } from '../adapters/push/payload.ts';
import wording from '../config/wording.json';
import type { Env } from '../env.ts';
import { CONTRACT_VERSION, type DeviceAlerts } from '@cooking-assistant/core';
import type { Announcement } from './announcements.ts';
import { pushesDue, speakerQueue } from './dispatch.ts';
import { cookAlerts } from './cook-alerts.ts';
import type { RunningCook } from './running.ts';
import type { Stores } from './state.ts';
import { isAfter } from './time.ts';

function deviceAlert({ id, text, repeat }: Omit<Announcement, 'at'>): AlertPush {
  const title = repeat ? wording.unconfirmedTitle : wording.alertTitle;
  return { alertId: id, title, body: text, speak: text };
}

/** The alerts still to come that a phone can schedule for itself. */
export function deviceAlerts(cook: RunningCook, { readings }: Stores, now: string): DeviceAlerts {
  const alerts = cookAlerts(cook, readings)
    .filter(({ at, unpredictable }) => isAfter(at, now) && !unpredictable)
    .map((alert) => ({ ...deviceAlert({ ...alert, repeat: false }), at: alert.at }));
  return { v: CONTRACT_VERSION, cook: cook.record.id, alerts };
}

export class Announcer {
  readonly #env: Env;
  readonly #stores: Stores;

  constructor(env: Env, stores: Stores) {
    this.#env = env;
    this.#stores = stores;
  }

  async pushDue(cook: RunningCook, now: string): Promise<void> {
    const due = pushesDue(cook, this.#stores, now);
    // Logged before sending, so nothing arriving meanwhile sends a second one.
    for (const { id } of due) this.#stores.log.add(id, 'pushed', now);
    await Promise.all(
      due.map((item) => pushToAll(this.#env, alertPush(cook.record.id, deviceAlert(item)))),
    );
  }

  /** Tells locked phones that the schedule they hold is out of date. */
  pushRefresh(cook: string): Promise<void> {
    return pushToAll(this.#env, refreshPush(cook));
  }

  /** Asks the house to come and fetch a sentence. False when it did not answer. */
  async nudgeIfNeeded(cook: RunningCook, now: string): Promise<boolean> {
    const waiting = speakerQueue(cook, this.#stores, now).filter(
      ({ id }) => !this.#stores.log.has(id, 'nudged'),
    );
    if (waiting.length === 0) return true;
    for (const { id } of waiting) this.#stores.log.add(id, 'nudged', now);
    if (await nudgeHouse(this.#env)) return true;
    for (const { id } of waiting) this.#stores.log.remove(id, 'nudged');
    return false;
  }
}
