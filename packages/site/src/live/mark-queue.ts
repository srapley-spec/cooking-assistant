import type { CookState, LocalMark, Mark } from '@cooking-assistant/core';
import { ApiFailure, type ApiClient } from '../api/client.ts';
import { Store } from '../store.ts';
import type { Kept } from './kept.ts';

export interface QueuedMark {
  cook: string;
  stepId: string;
  as: Mark | 'undo';
  at: string;
}

/** Who a mark is shown as being by, until the Worker says. */
const THIS_DEVICE = 'this device';

const concernsSameStep = (a: QueuedMark, b: QueuedMark) =>
  a.cook === b.cook && a.stepId === b.stepId;

/**
 * Marks made on this device that the Worker has not answered for. Each is tried at once, and again
 * whenever the connection returns. Only the last mark of a step is kept, and sending one twice is
 * harmless, so a lost answer does no damage.
 */
export class MarkQueue {
  readonly marks: Store<QueuedMark[]>;
  private readonly api: Pick<ApiClient, 'markStep'>;
  private sending: Promise<void> | undefined;

  constructor(api: Pick<ApiClient, 'markStep'>, kept: Kept<QueuedMark[]>) {
    this.api = api;
    this.marks = new Store(kept.read() ?? []);
    this.marks.subscribe((marks) => (marks.length > 0 ? kept.write(marks) : kept.clear()));
  }

  add(mark: QueuedMark): void {
    const others = this.marks.value.filter((held) => !concernsSameStep(held, mark));
    this.marks.set([...others, mark]);
  }

  /** What a cook looks like with this device's own marks on it. */
  localMarks(cook: string): LocalMark[] {
    return this.marks.value
      .filter((held) => held.cook === cook)
      .map(({ stepId, as, at }) => ({
        stepId,
        mark: as === 'undo' ? null : { mark: as, at, by: THIS_DEVICE },
      }));
  }

  clear(): void {
    this.marks.set([]);
  }

  /** Sends what is waiting, in order. Resolves with the refusals, once nothing more can be done. */
  async send(accept: (cook: CookState) => void): Promise<ApiFailure[]> {
    while (this.sending) await this.sending;
    const refused: ApiFailure[] = [];
    this.sending = this.sendAll(accept, refused).finally(() => (this.sending = undefined));
    await this.sending;
    return refused;
  }

  private async sendAll(accept: (cook: CookState) => void, refused: ApiFailure[]): Promise<void> {
    for (let next = this.marks.value[0]; next; next = this.marks.value[0]) {
      try {
        accept(await this.api.markStep(next.cook, next.stepId, next.as, next.at));
      } catch (error) {
        if (!(error instanceof ApiFailure)) throw error;
        if (isWorthAnotherTry(error)) return;
        refused.push(error);
      }
      this.remove(next);
    }
  }

  /** By identity: the person may have marked the step again while this one was on its way. */
  private remove(sent: QueuedMark): void {
    this.marks.set(this.marks.value.filter((held) => held !== sent));
  }
}

const isWorthAnotherTry = ({ code }: ApiFailure): boolean =>
  code === 'offline' || code === 'unavailable' || code === 'rate-limited';
