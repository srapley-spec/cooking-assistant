import type { Announcer } from './announcer.ts';
import type { Connections } from './connections.ts';
import { nextLook } from './dispatch.ts';
import type { RunningCook } from './running.ts';
import type { Stores } from './state.ts';
import { now } from './time.ts';

export interface LookoutParts {
  storage: DurableObjectStorage;
  stores: Stores;
  connections: Connections;
  announcer: Announcer;
  /** The cook as it is when asked. */
  current: () => RunningCook;
}

/** Announces what is due, and sees to it that the cook is looked at again when something will be. */
export class Lookout {
  readonly #parts: LookoutParts;

  constructor(parts: LookoutParts) {
    this.#parts = parts;
  }

  async announce(cook: RunningCook, scheduleChanged: boolean) {
    const { announcer, current } = this.#parts;
    const [houseTookIt] = await Promise.all([
      announcer.nudgeIfNeeded(cook, now()),
      announcer.pushDue(cook, now()),
      ...(scheduleChanged ? [announcer.pushRefresh(cook.record.id)] : []),
    ]);
    if (!houseTookIt) await this.schedule(current(), true);
  }

  async schedule(cook: RunningCook, retry = false) {
    const { storage, stores, connections } = this.#parts;
    const { watching } = connections;
    const next = nextLook(cook, stores, { watching, retry, now: now() });
    if (next) await storage.setAlarm(Date.parse(next));
    else await storage.deleteAlarm();
  }
}
