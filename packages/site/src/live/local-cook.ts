import cookConfig from '../config/cook.json';
import type { ApiClient } from '../api/client.ts';
import type { CookConnection, LiveCook } from './cook-connection.ts';
import { Kept, type KeyValueStorage } from './kept.ts';
import { MarkQueue, type QueuedMark } from './mark-queue.ts';

const HOUR = 3_600_000;

type HeldCook = Pick<LiveCook, 'cook' | 'heardAt'>;

/** What this device remembers of the cook in progress, so it survives a page load with no signal. */
export class LocalCook {
  readonly marks: MarkQueue;
  private readonly held: Kept<HeldCook>;

  constructor(storage: KeyValueStorage, api: Pick<ApiClient, 'markStep'>) {
    this.held = new Kept(storage, 'live-cook');
    this.marks = new MarkQueue(api, new Kept<QueuedMark[]>(storage, 'waiting-marks'));
  }

  /** Gives the connection what was kept, then keeps what it hears. Returns a way to stop. */
  follow(connection: CookConnection): () => void {
    const held = this.held.read();
    if (held && Date.now() - held.heardAt < cookConfig.keepCookHours * HOUR) {
      connection.restore(held);
    }
    return connection.state.subscribe(({ link, cook, heardAt }) => {
      const isOver = cook?.finished ?? (link === 'idle' || link === 'signed-out');
      if (isOver) this.held.clear();
      // With no cook and no answer yet, what was kept may still be right.
      else if (cook) this.held.write({ cook, heardAt });
    });
  }

  clear(): void {
    this.held.clear();
    this.marks.clear();
  }
}
