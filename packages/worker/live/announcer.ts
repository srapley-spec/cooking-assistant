/** Sends what has to be announced to the phones and the house, once each. */
import { nudgeHouse } from '../adapters/house.ts';
import { pushToAll } from '../adapters/push/index.ts';
import { alertPush, refreshPush, type AlertPush } from '../adapters/push/payload.ts';
import wording from '../config/wording.json';
import type { Env } from '../env.ts';
import type { AlertLog } from './alert-log.ts';
import type { Announcement } from './announcements.ts';
import { pushesDue, speakerQueue } from './dispatch.ts';
import type { RunningCook } from './running.ts';

export function deviceAlert({ id, text, repeat }: Omit<Announcement, 'at'>): AlertPush {
  const title = repeat ? wording.unconfirmedTitle : wording.alertTitle;
  return { alertId: id, title, body: text, speak: text };
}

export class Announcer {
  readonly #env: Env;
  readonly #log: AlertLog;

  constructor(env: Env, log: AlertLog) {
    this.#env = env;
    this.#log = log;
  }

  async pushDue(cook: RunningCook, now: string): Promise<void> {
    const due = pushesDue(cook, this.#log, now);
    // Logged before sending, so nothing arriving meanwhile sends a second one.
    for (const { id } of due) this.#log.add(id, 'pushed', now);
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
    const waiting = speakerQueue(cook, this.#log, now).filter(
      ({ id }) => !this.#log.has(id, 'nudged'),
    );
    if (waiting.length === 0) return true;
    for (const { id } of waiting) this.#log.add(id, 'nudged', now);
    if (await nudgeHouse(this.#env)) return true;
    for (const { id } of waiting) this.#log.remove(id, 'nudged');
    return false;
  }
}
