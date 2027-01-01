/** Every request to the Worker (docs/interfaces.md section 2). */
import {
  isApiError,
  type ApiErrorCode,
  type CookMode,
  type CookState,
  type Mark,
  type ProbeCurve,
  type ProbeCurves,
  type OvenRequest,
  type ProbePut,
  type Problem,
} from '@cooking-assistant/core';
import type { StoredNow } from '../catalogue/catalogue.ts';
import catalogue from '../config/catalogue.json';
import type { PushRegistration } from '../platform/index.ts';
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

  /** `at` is when the person tapped, which can be long before it could be sent. */
  markStep(cook: string, step: string, mark: Mark | 'undo', at?: string): Promise<CookState> {
    const path = `${cookPath(cook)}/steps/${encodeURIComponent(step)}`;
    return this.ask('POST', path, { mark, ...(at !== undefined && { at }) });
  }

  /** In a cook at its own pace: sets a timer or a roast going from now, or takes that back. */
  startStep(cook: string, step: string, start: boolean): Promise<CookState> {
    return this.ask('POST', `${cookPath(cook)}/steps/${encodeURIComponent(step)}/start`, { start });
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

  /** Says what a probe is in, or with null that it is in nothing. */
  putProbe(cook: string, probe: number, place: ProbePut | null): Promise<CookState> {
    return this.ask('PUT', `${cookPath(cook)}/probes/${probe}`, { place });
  }

  /** Asks an oven to heat, or to stop. */
  orderOven(cook: string, oven: string, request: OvenRequest): Promise<CookState> {
    return this.ask('POST', `${cookPath(cook)}/ovens/${encodeURIComponent(oven)}`, request);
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

  /** Takes a cook out of the app, ending it first if it is still going. */
  deleteCook(cook: string): Promise<void> {
    return this.ask('DELETE', cookPath(cook));
  }

  /** Puts back a cook that was deleted, as one that has ended. */
  restoreCook(cook: string): Promise<void> {
    return this.ask('POST', `${cookPath(cook)}/restore`);
  }

  async curves(cook: string): Promise<ProbeCurve[]> {
    return (await this.ask<ProbeCurves>('GET', `${cookPath(cook)}/curves`)).curves;
  }

  reportSpoken(cook: string, alertId: string, device: string): Promise<void> {
    return this.ask('POST', `${cookPath(cook)}/spoken`, { alertId, device });
  }

  registerPush(registration: PushRegistration): Promise<void> {
    return this.ask('POST', '/push/register', registration);
  }

  cookState(cook: string): Promise<CookState> {
    return this.ask('GET', `${cookPath(cook)}/state`);
  }

  /**
   * Every recipe and menu as stored now, or null on a device that is not signed in. Every screen
   * waits for it, so it is given up on quickly: the built recipes are already there.
   */
  storedNow(): Promise<StoredNow | null> {
    if (this.session.token.value === null) return Promise.resolve(null);
    return this.ask('GET', '/library', undefined, catalogue.storedNowLimitMs);
  }

  signOut(): void {
    this.session.end();
  }

  /** As a signed-in device. `limitMs` is for a request known to be slow, such as asking a model. */
  ask<T>(
    method: string,
    path: string,
    body?: object,
    limitMs?: number,
    extra?: Record<string, string>,
  ): Promise<T> {
    return this.signedIn((token) => this.send<T>(method, path, body, token, limitMs, extra));
  }

  /** As a device whose session has not started here, or as nobody. */
  askAs<T>(token: string | null, method: string, path: string, body?: object): Promise<T> {
    return this.send<T>(method, path, body, token);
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
    extra: Record<string, string> = {},
  ): Promise<Response> {
    const headers: Record<string, string> = { ...extra };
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
