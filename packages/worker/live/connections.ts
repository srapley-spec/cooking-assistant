/** The open live connections of one cook, and the one-use tickets that let a page open one. */
import type { CookState } from '@cooking-assistant/core';
import { hash, randomToken } from '../auth/tokens.ts';
import live from '../config/live.json';

/** Why the Worker closed a connection. The page fetches a new ticket, or signs in again. */
export const CLOSE = { badTicket: 4401, signedOut: 4403, cookEnded: 4410, tooMany: 4429 } as const;

interface Ticket {
  deviceId: string;
  expiresAt: number;
}

export class Connections {
  readonly #ctx: DurableObjectState;

  constructor(ctx: DurableObjectState) {
    this.#ctx = ctx;
  }

  get watching(): boolean {
    return this.#ctx.getWebSockets().length > 0;
  }

  async issueTicket(deviceId: string): Promise<string> {
    await this.#dropTickets(({ expiresAt }) => expiresAt <= Date.now());
    const ticket = randomToken();
    const expiresAt = Date.now() + live.ticketSeconds * 1000;
    await this.#ctx.storage.put<Ticket>(`ticket:${await hash(ticket)}`, { deviceId, expiresAt });
    return ticket;
  }

  async #dropTickets(unwanted: (ticket: Ticket) => boolean) {
    const tickets = await this.#ctx.storage.list<Ticket>({ prefix: 'ticket:' });
    const keys = [...tickets].filter(([, ticket]) => unwanted(ticket)).map(([key]) => key);
    // Storage deletes at most this many at once.
    for (let n = 0; n < keys.length; n += 128)
      await this.#ctx.storage.delete(keys.slice(n, n + 128));
  }

  /** The device a ticket was given to, or null. Using a ticket destroys it. */
  async #redeem(ticket: string): Promise<string | null> {
    const key = `ticket:${await hash(ticket)}`;
    return this.#ctx.storage.transaction(async (storage) => {
      const found = await storage.get<Ticket>(key);
      if (!found) return null;
      await storage.delete(key);
      return found.expiresAt > Date.now() ? found.deviceId : null;
    });
  }

  /** A refused page still gets a connection, closed at once with the reason it can act on. */
  async open(ticket: string, state: () => CookState): Promise<Response> {
    const deviceId = await this.#redeem(ticket);
    const { 0: client, 1: server } = new WebSocketPair();
    const refuse = (code: number, reason: string) => {
      server.accept();
      server.close(code, reason);
      return new Response(null, { status: 101, webSocket: client });
    };
    if (deviceId === null) return refuse(CLOSE.badTicket, 'This ticket is not valid');
    if (this.#ctx.getWebSockets().length >= live.maxConnections) {
      return refuse(CLOSE.tooMany, 'Too many screens are watching this cook');
    }
    this.#ctx.acceptWebSocket(server, [deviceId]);
    server.send(message(state()));
    return new Response(null, { status: 101, webSocket: client });
  }

  send(state: CookState) {
    const text = message(state);
    for (const socket of this.#ctx.getWebSockets()) {
      try {
        socket.send(text);
      } catch {
        // Already closing. The page reconnects by itself.
      }
    }
  }

  /** Shuts a signed-out device out, including with a ticket it has not used yet. */
  async closeDevice(deviceId: string) {
    await this.#dropTickets((ticket) => ticket.deviceId === deviceId);
    for (const socket of this.#ctx.getWebSockets(deviceId)) {
      socket.close(CLOSE.signedOut, 'This device was signed out');
    }
  }

  closeAll() {
    for (const socket of this.#ctx.getWebSockets()) socket.close(CLOSE.cookEnded, 'Cook ended');
  }
}

function message(state: CookState): string {
  return JSON.stringify({ type: 'state', ...state });
}
