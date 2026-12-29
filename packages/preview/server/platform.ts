/** The few things a Worker has and a browser does not. */
import { SocketPair } from './sockets.ts';

interface UpgradeInit extends ResponseInit {
  webSocket?: WebSocket | null;
}

const SWITCHING = 101;
const NO_CONTENT = 204;

/** A browser will not make the answer that hands over a connection, so this carries it. */
class WorkerResponse extends Response {
  readonly handedOver: unknown;

  constructor(body?: BodyInit | null, init: UpgradeInit = {}) {
    super(body, init.status === SWITCHING ? { status: NO_CONTENT } : init);
    this.handedOver = init.webSocket;
  }
}

/** The connection an answer handed over. */
export const socketFrom = (response: Response): unknown =>
  response instanceof WorkerResponse ? response.handedOver : undefined;

/** Compares two hashes. There is nobody here to time it. */
const timingSafeEqual = (left: Uint8Array, right: Uint8Array): boolean =>
  left.length === right.length && left.every((byte, index) => byte === right[index]);

/** `outside` answers whatever the Worker asks of the rest of the world. */
export function becomeWorker(outside: (request: Request) => Promise<Response>): void {
  Object.assign(globalThis, {
    Response: WorkerResponse,
    WebSocketPair: SocketPair,
    fetch: (input: RequestInfo, init?: RequestInit) => outside(new Request(input, init)),
  });
  Object.assign(crypto.subtle, { timingSafeEqual });
}
