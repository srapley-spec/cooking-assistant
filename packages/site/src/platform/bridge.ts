/** The wire between the web screens and the Swift frame. Contract: docs/interfaces.md section 13. */

export const BRIDGE_ENVELOPE_VERSION = 1;

export interface BridgeRequest {
  v: number;
  id: string;
  method: string;
  params: Record<string, unknown>;
}

export interface BridgePort {
  postMessage(message: BridgeRequest): unknown;
}

/** The parts of `window` the bridge needs, so tests can supply a fake frame. */
export interface BridgeHost {
  webkit?: { messageHandlers?: { bridge?: BridgePort } };
  __bridge?: { receive(message: unknown): void };
}

export class BridgeError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'BridgeError';
    this.code = code;
  }
}

interface Pending {
  resolve(result: unknown): void;
  reject(error: BridgeError): void;
  timer: ReturnType<typeof setTimeout> | undefined;
}

type EventListener = (data: Record<string, unknown>) => void;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const findBridgePort = (host: BridgeHost): BridgePort | undefined =>
  host.webkit?.messageHandlers?.bridge;

export class BridgeClient {
  private readonly pending = new Map<string, Pending>();
  private readonly listeners = new Map<string, Set<EventListener>>();
  private readonly port: BridgePort;
  private lastId = 0;

  constructor(host: BridgeHost, port: BridgePort) {
    this.port = port;
    host.__bridge = { receive: (message) => this.receive(message) };
  }

  /** Without a time limit the call waits for as long as a person takes to answer a prompt. */
  call(method: string, params: Record<string, unknown> = {}, limitMs?: number): Promise<unknown> {
    const id = String(++this.lastId);
    return new Promise((resolve, reject) => {
      const timer =
        limitMs === undefined
          ? undefined
          : setTimeout(
              () =>
                this.settle(id, (p) =>
                  p.reject(new BridgeError('no-reply', `No reply to ${method}`)),
                ),
              limitMs,
            );
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.port.postMessage({ v: BRIDGE_ENVELOPE_VERSION, id, method, params });
      } catch (cause) {
        this.settle(id, (p) => p.reject(new BridgeError('failed', String(cause))));
      }
    });
  }

  listen(event: string, listener: EventListener): () => void {
    const existing = this.listeners.get(event) ?? new Set<EventListener>();
    this.listeners.set(event, existing.add(listener));
    return () => existing.delete(listener);
  }

  private receive(message: unknown): void {
    if (!isRecord(message) || message['v'] !== BRIDGE_ENVELOPE_VERSION) return;
    if (typeof message['event'] === 'string') {
      const data = isRecord(message['data']) ? message['data'] : {};
      for (const listener of [...(this.listeners.get(message['event']) ?? [])]) listener(data);
      return;
    }
    if (typeof message['id'] !== 'string') return;
    const { error, result } = message;
    this.settle(message['id'], (p) => {
      if (!isRecord(error)) {
        p.resolve(result);
        return;
      }
      const code = typeof error['code'] === 'string' ? error['code'] : 'failed';
      const text = typeof error['message'] === 'string' ? error['message'] : code;
      p.reject(new BridgeError(code, text));
    });
  }

  private settle(id: string, finish: (pending: Pending) => void): void {
    const pending = this.pending.get(id);
    if (!pending) return;
    this.pending.delete(id);
    clearTimeout(pending.timer);
    finish(pending);
  }
}
