/** Every request to the Worker (docs/interfaces.md section 2). */
import {
  isApiError,
  type ApiErrorCode,
  type CookMode,
  type CookState,
  type DeviceAlert,
  type Mark,
  type ProbeCurve,
  type ProbeCurves,
} from '@cooking-assistant/core';
import type { PushRegistration } from '../platform/index.ts';
import type { Session } from '../session/session.ts';

const BASE = '/api/v1';
const NO_CONTENT = 204;
const REQUEST_LIMIT_MS = 10_000;

/** `offline` means no answer came at all, so nothing is known about whether it took effect. */
export type FailureCode = ApiErrorCode | 'offline';

export class ApiFailure extends Error {
  readonly code: FailureCode;

  constructor(code: FailureCode, message: string) {
    super(message);
    this.name = 'ApiFailure';
    this.code = code;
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

  /** `at` is when the person tapped, which can be long before it could be sent. */
  markStep(cook: string, step: string, mark: Mark | 'undo', at?: string): Promise<CookState> {
    const path = `${cookPath(cook)}/steps/${encodeURIComponent(step)}`;
    return this.ask('POST', path, { mark, ...(at !== undefined && { at }) });
  }

  shift(cook: string, minutes: number): Promise<CookState> {
    return this.ask('POST', `${cookPath(cook)}/shift`, { minutes });
  }

  addTimer(cook: string, text: string, minutes: number): Promise<CookState> {
    return this.ask('POST', `${cookPath(cook)}/timers`, { text, minutes });
  }

  /** Makes a running timer end this many minutes from now. */
  changeTimer(cook: string, timer: string, minutes: number): Promise<CookState> {
    const path = `${cookPath(cook)}/timers/${encodeURIComponent(timer)}`;
    return this.ask('PUT', path, { minutes });
  }

  /** A temperature read by hand, for a kitchen whose probes do not report. */
  addReading(cook: string, probe: number, value: number): Promise<CookState> {
    return this.ask('POST', `${cookPath(cook)}/readings`, { probe, value });
  }

  setSpeaker(cook: string, on: boolean): Promise<CookState> {
    return this.ask('POST', `${cookPath(cook)}/speaker`, { on });
  }

  /** Keeps or takes back something the assistant changed. */
  settleChange(cook: string, change: string, as: 'confirm' | 'undo'): Promise<CookState> {
    return this.ask('POST', `${cookPath(cook)}/${as}/${encodeURIComponent(change)}`);
  }

  async finishCook(cook: string): Promise<CookState> {
    const answer = await this.ask<{ cook: CookState }>('POST', `${cookPath(cook)}/finish`, {});
    return answer.cook;
  }

  async curves(cook: string): Promise<ProbeCurve[]> {
    return (await this.ask<ProbeCurves>('GET', `${cookPath(cook)}/curves`)).curves;
  }

  /** The alerts still to come, ready for the device to schedule. */
  async deviceAlerts(): Promise<DeviceAlert[]> {
    const answer = await this.ask<{ alerts: DeviceAlert[] } | undefined>(
      'GET',
      '/cooks/active/alerts',
    );
    return answer?.alerts ?? [];
  }

  reportSpoken(cook: string, alertId: string, device: string): Promise<void> {
    return this.ask('POST', `${cookPath(cook)}/spoken`, { alertId, device });
  }

  registerPush(registration: PushRegistration): Promise<void> {
    return this.ask('POST', '/push/register', registration);
  }

  signOut(): void {
    this.session.end();
  }

  /** As a signed-in device. A refused token is a revoked one, so the device is signed out. */
  private async ask<T>(method: string, path: string, body?: object): Promise<T> {
    const token = this.session.token.value;
    try {
      return await this.send<T>(method, path, body, token);
    } catch (error) {
      const refused = error instanceof ApiFailure && error.code === 'unauthorised';
      // Not if the person has signed in again while this request was on its way.
      if (refused && this.session.token.value === token) this.session.end();
      throw error;
    }
  }

  private async send<T>(
    method: string,
    path: string,
    body: object | undefined,
    token: string | null,
  ): Promise<T> {
    const headers: Record<string, string> = {};
    if (body) headers['content-type'] = 'application/json';
    if (token) headers['authorization'] = `Bearer ${token}`;
    const signal = AbortSignal.timeout(REQUEST_LIMIT_MS);
    const init = { method, headers, signal, ...(body && { body: JSON.stringify(body) }) };

    const response = await this.fetch(`${BASE}${path}`, init).catch((cause: unknown) => {
      throw new ApiFailure('offline', String(cause));
    });
    if (response.status === NO_CONTENT) return undefined as T;
    const answer: unknown = await response.json().catch(() => null);
    if (isApiError(answer)) throw new ApiFailure(answer.error.code, answer.error.message);
    if (!response.ok || answer === null) {
      throw new ApiFailure('unavailable', `${method} ${path} answered ${response.status}`);
    }
    return answer as T;
  }
}

const cookPath = (cook: string): string => `/cooks/${encodeURIComponent(cook)}`;

export const livePath = (cook: string, ticket: string): string =>
  `${BASE}${cookPath(cook)}/live?ticket=${encodeURIComponent(ticket)}`;
