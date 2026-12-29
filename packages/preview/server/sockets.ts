/** Two ends of a live connection inside one page, in place of a WebSocket across a network. */

interface Arrival {
  data?: unknown;
  code?: number;
}
type Listener = (arrival: Arrival) => void;

export class SocketEnd {
  other: SocketEnd | undefined;
  /** What arrived before anybody was listening. */
  private waiting: Arrival[] = [];
  private listener: Listener | undefined;

  accept(): void {
    // Nothing to agree on: the other end is in the same page.
  }

  listen(listener: Listener): void {
    this.listener = listener;
    for (const arrival of this.waiting.splice(0)) listener(arrival);
  }

  send(data: unknown): void {
    this.other?.arrive({ data });
  }

  close(code = 1000): void {
    const { other } = this;
    if (!other) return;
    this.other = undefined;
    other.other = undefined;
    other.arrive({ code });
  }

  get isOpen(): boolean {
    return this.other !== undefined;
  }

  /** Later, as across a network, so nobody is called back in the middle of what they are doing. */
  private arrive(arrival: Arrival): void {
    setTimeout(() => {
      if (this.listener) this.listener(arrival);
      else this.waiting.push(arrival);
    });
  }
}

export class SocketPair {
  readonly 0 = new SocketEnd();
  readonly 1 = new SocketEnd();

  constructor() {
    this[0].other = this[1];
    this[1].other = this[0];
  }
}
