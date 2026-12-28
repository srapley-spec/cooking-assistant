import type { CookState } from '@cooking-assistant/core';
import { ApiFailure, livePath, type ApiClient } from '../api/client.ts';
import { Store } from '../store.ts';
import type { LiveSocket } from './live-socket.ts';

export interface ConnectionTiming {
  /** The Worker speaks at least every 15 seconds; silence for this long means the line is dead. */
  silenceMs: number;
  /** How often to look for a cook when there is none. */
  lookAgainMs: number;
  /** Waits between tries, the last repeated for as long as it takes. */
  retryMs: number[];
}

export const LIVE_TIMING: ConnectionTiming = {
  silenceMs: 30_000,
  lookAgainMs: 15_000,
  retryMs: [500, 1_000, 2_000, 5_000, 10_000],
};

export interface LiveCook {
  link: 'connecting' | 'live' | 'lost' | 'idle' | 'signed-out';
  /** The last state heard, kept while the link is lost so the screen still shows the steps. */
  cook: CookState | null;
  /** This device's clock when that state arrived, for counting on from the Worker's time. */
  heardAt: number;
}

const DEVICE_REVOKED = 4403;

/** Finds the active cook and keeps its state current, whatever the network does. */
export class CookConnection {
  readonly state = new Store<LiveCook>({ link: 'connecting', cook: null, heardAt: 0 });
  private readonly api: ApiClient;
  private readonly connect: (path: string) => LiveSocket;
  private readonly timing: ConnectionTiming;
  private socket: LiveSocket | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private tries = 0;
  /** Counts starts and stops, so an answer from before a stop is dropped. */
  private run = 0;

  constructor(
    api: ApiClient,
    connect: (path: string) => LiveSocket,
    timing: ConnectionTiming = LIVE_TIMING,
  ) {
    this.api = api;
    this.connect = connect;
    this.timing = timing;
  }

  /** Until it has heard again, what it holds may be old, so it does not go on saying `live`. */
  start(): void {
    this.stop();
    this.setLink('connecting');
    void this.open(this.run);
  }

  stop(): void {
    this.run += 1;
    clearTimeout(this.timer);
    this.dropSocket();
  }

  /** Shows a cook kept from before, until the Worker answers. */
  restore({ cook, heardAt }: Pick<LiveCook, 'cook' | 'heardAt'>): void {
    if (this.state.value.cook === null) this.state.set({ link: 'connecting', cook, heardAt });
  }

  /** Takes a state from the socket or from the answer to a change, whichever is newer. */
  accept(cook: CookState): void {
    const held = this.state.value.cook;
    if (held?.id === cook.id && Date.parse(cook.now) < Date.parse(held.now)) return;
    this.state.set({ link: this.state.value.link, cook, heardAt: Date.now() });
  }

  private async open(run: number): Promise<void> {
    try {
      const id = await this.api.activeCook();
      if (run !== this.run) return;
      if (id === null) {
        this.state.set({ link: 'idle', cook: null, heardAt: 0 });
        this.again(this.timing.lookAgainMs);
        return;
      }
      const ticket = await this.api.liveTicket(id);
      if (run !== this.run) return;
      this.listen(this.connect(livePath(id, ticket)));
    } catch (error) {
      if (run !== this.run) return;
      if (error instanceof ApiFailure && error.code === 'unauthorised') this.signedOut();
      else this.lost();
    }
  }

  private listen(socket: LiveSocket): void {
    this.socket = socket;
    this.watchForSilence();
    socket.onmessage = ({ data }) => {
      const cook = readState(data);
      if (!cook) return;
      this.tries = 0;
      this.watchForSilence();
      this.accept(cook);
      this.setLink('live');
      if (cook.finished) this.again(this.timing.lookAgainMs);
    };
    socket.onclose = ({ code }) => {
      if (code === DEVICE_REVOKED) this.signedOut();
      else this.lost();
    };
  }

  private watchForSilence(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.lost(), this.timing.silenceMs);
  }

  private lost(): void {
    this.setLink('lost');
    const { retryMs } = this.timing;
    const wait = retryMs[Math.min(this.tries, retryMs.length - 1)] ?? 0;
    this.tries += 1;
    this.again(wait);
  }

  private signedOut(): void {
    this.stop();
    this.api.signOut();
    this.state.set({ link: 'signed-out', cook: null, heardAt: 0 });
  }

  private again(waitMs: number): void {
    clearTimeout(this.timer);
    this.dropSocket();
    this.timer = setTimeout(() => void this.open(this.run), waitMs);
  }

  private setLink(link: LiveCook['link']): void {
    if (this.state.value.link !== link) this.state.set({ ...this.state.value, link });
  }

  private dropSocket(): void {
    if (!this.socket) return;
    this.socket.onmessage = null;
    this.socket.onclose = null;
    this.socket.close();
    this.socket = undefined;
  }
}

/** Anything that is not a state, such as a reply to a ping, is ignored. */
function readState(data: unknown): CookState | null {
  if (typeof data !== 'string') return null;
  try {
    const message = JSON.parse(data) as Partial<CookState> & { type?: string };
    return message.type === 'state' && message.v === 1 ? (message as CookState) : null;
  } catch {
    return null;
  }
}
