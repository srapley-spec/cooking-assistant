/** Every request to the Worker (docs/interfaces.md section 2). */
import {
  isApiError,
  type ApiErrorCode,
  type CookMode,
  type CookState,
  type Mark,
  type Problem,
} from '@cooking-assistant/core';
import type { Session } from '../session/session.ts';

const BASE = '/api/v1';
const NO_CONTENT = 204;
const REQUEST_LIMIT_MS = 10_000;

/** `offline` means no answer came at all, so nothing is known about whether it took effect. */
export type FailureCode = ApiErrorCode | 'offline';

export class ApiFailure extends Error {
  readonly code: FailureCode;
  /** With `invalid`: each thing that is wrong, and where. */
  readonly details: Problem[];

  constructor(code: FailureCode, message: string, details: Problem[] = []) {
    super(message);
    this.name = 'ApiFailure';
    this.code = code;
    this.details = details;
  }
}

export interface SignedIn {
  token: string;
  /** The names to offer when asking who uses this device. */
  people: string[];
}

type Fetch = (path: string, init: RequestInit) => Promise<Response>;

export class ApiClient {
  private readonly fetch: Fetch;
  private readonly session: Pick<Session, 'token' | 'end'>;

  constructor(fetch: Fetch, session: Pick<Session, 'token' | 'end'>) {
    this.fetch = fetch;
    this.session = session;
  }

  /** The caller starts the session, once the person has said who uses the device. */
  signIn(code: string, name: string): Promise<SignedIn> {
    return this.send<SignedIn>('POST', '/devices', { code, name }, null);
  }

  setPerson(person: string, token: string): Promise<void> {
    return this.send('PUT', '/devices/me', { person }, token);
  }

  /** Null when nothing is being cooked. */
  async activeCook(): Promise<string | null> {
    const active = await this.ask<{ id: string } | undefined>('GET', '/cooks/active');
    return active?.id ?? null;
  }

  /** Starts cooking a plan, and answers with the cook's id. Only one can run at a time. */
  async startCook(plan: string, mode: CookMode): Promise<string> {
    const { id } = await this.ask<{ id: string }>('POST', '/cooks', { plan, mode });
    return id;
  }

  async liveTicket(cook: string): Promise<string> {
    const { ticket } = await this.ask<{ ticket: string }>('POST', `${cookPath(cook)}/ticket`);
    return ticket;
  }

  cookState(cook: string): Promise<CookState> {
    return this.ask('GET', `${cookPath(cook)}/state`);
  }

  markStep(cook: string, step: string, mark: Mark | 'undo'): Promise<CookState> {
    return this.ask('POST', `${cookPath(cook)}/steps/${encodeURIComponent(step)}`, { mark });
  }

  signOut(): void {
    this.session.end();
  }

  /** As a signed-in device. `limitMs` is for a request known to be slow, such as asking a model. */
  ask<T>(method: string, path: string, body?: object, limitMs?: number): Promise<T> {
    return this.signedIn((token) => this.send<T>(method, path, body, token, limitMs));
  }

  /** A picture, from the address the Worker gave. An image tag cannot send the sign-in itself. */
  picture(url: string): Promise<Blob> {
    return this.signedIn(async (token) => {
      const path = url.slice(BASE.length);
      const response = await this.fetchFrom('GET', path, undefined, token);
      return response.ok ? response.blob() : read<never>(response);
    });
  }

  /** A refused token is a revoked one, so the device is signed out. */
  private async signedIn<T>(work: (token: string | null) => Promise<T>): Promise<T> {
    const token = this.session.token.value;
    try {
      return await work(token);
    } catch (error) {
      const refused = error instanceof ApiFailure && error.code === 'unauthorised';
      // Not if the person has signed in again while this request was on its way.
      if (refused && this.session.token.value === token) this.session.end();
      throw error;
    }
  }

  private async send<T>(...request: Parameters<ApiClient['fetchFrom']>): Promise<T> {
    return read<T>(await this.fetchFrom(...request));
  }

  private fetchFrom(
    method: string,
    path: string,
    body: object | undefined,
    token: string | null,
    limitMs = REQUEST_LIMIT_MS,
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (body) headers['content-type'] = 'application/json';
    if (token) headers['authorization'] = `Bearer ${token}`;
    const signal = AbortSignal.timeout(limitMs);
    const init = { method, headers, signal, ...(body && { body: JSON.stringify(body) }) };
    return this.fetch(`${BASE}${path}`, init).catch((cause: unknown) => {
      throw new ApiFailure('offline', String(cause));
    });
  }
}

async function read<T>(response: Response): Promise<T> {
  if (response.status === NO_CONTENT) return undefined as T;
  const answer: unknown = await response.json().catch(() => null);
  if (isApiError(answer)) {
    const { code, message, details } = answer.error;
    throw new ApiFailure(code, message, details);
  }
  if (!response.ok || answer === null) {
    throw new ApiFailure('unavailable', `${response.url} answered ${response.status}`);
  }
  return answer as T;
}

const cookPath = (cook: string): string => `/cooks/${encodeURIComponent(cook)}`;

export const livePath = (cook: string, ticket: string): string =>
  `${BASE}${cookPath(cook)}/live?ticket=${encodeURIComponent(ticket)}`;
