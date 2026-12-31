import type { Passkeys } from './passkeys.ts';

/** What a screen may ask of the device it runs on. Screens use this, never the bridge itself. */
import type { JpegImage } from '@cooking-assistant/core';

export type Permission = 'allowed' | 'denied' | 'not-asked';

/** Why something could not be done. `unavailable` means this device has no way to do it. */
export type FailureReason = 'denied' | 'unavailable' | 'failed';

export type Outcome<T> =
  { ok: true; value: T } | { ok: false; reason: FailureReason; message: string };

export interface PlatformInfo {
  /** Bridge version, or null in a plain browser. */
  bridge: number | null;
  app: string | null;
  device: 'phone' | 'pad' | 'browser';
  notifications: Permission | 'unavailable';
  reminders: Permission | 'unavailable';
  /** Whether alerts are said in words. Left out by an app too old to do anything else. */
  aloud?: boolean;
}

/** The one alert format, shared with `GET /cooks/active/alerts`. `speak` is null for a silent one. */
export interface ScheduledAlert {
  alertId: string;
  at: string;
  title: string;
  body: string;
  speak: string | null;
}

export interface PushRegistration {
  deviceToken: string;
  environment: 'sandbox' | 'production';
}

/** One thing shared from another app, such as a link from a browser. All empty when nothing waits. */
export interface SharedThing {
  text: string | null;
  photo: JpegImage | null;
  /** How many more are waiting. */
  left: number;
}

export interface PlatformEvents {
  'notification.opened': { alertId: string; cook: string };
  'push.received': { cook: string };
  'app.foreground': Record<string, never>;
  'share.received': Record<string, never>;
}

export type PlatformEventName = keyof PlatformEvents;

export type PlatformEventHandler<N extends PlatformEventName> = (data: PlatformEvents[N]) => void;

export interface Platform {
  /**
   * True when the device itself speaks scheduled alerts during a cook and reports them spoken.
   * The screens must then do neither, or an alert would be said twice.
   */
  readonly speaksScheduledAlerts: boolean;
  readonly passkeys: Passkeys;
  /** Offers an address to send with any app, or copies it where nothing can be offered. */
  share: (title: string, url: string) => Promise<Outcome<{ copied: boolean }>>;
  info(): Promise<PlatformInfo>;
  requestNotificationPermission(): Promise<Outcome<{ state: Permission }>>;
  /** Replaces every pending notification with this list; an empty list clears them. */
  scheduleAlerts(cook: string, alerts: ScheduledAlert[]): Promise<Outcome<{ scheduled: number }>>;
  registerForPush(): Promise<Outcome<PushRegistration>>;
  /** Resolves when the sentence has been said, or with `spoke: false` if it was interrupted. */
  speak(id: string, text: string): Promise<Outcome<{ spoke: boolean }>>;
  /** Whether this device says alerts in words, or only makes a sound. The device remembers it. */
  setAloud(on: boolean): Promise<Outcome<void>>;
  /** A short sound without words, for a page that announces alerts by itself. */
  chime(): Promise<Outcome<void>>;
  setCookActive(active: boolean): Promise<Outcome<void>>;
  addReminders(list: string, items: string[]): Promise<Outcome<{ added: number }>>;
  /** `opened: false` means the app for that address is not installed. */
  openExternal(url: string): Promise<Outcome<{ opened: boolean }>>;
  /** Hands the sign-in token to the device's own secure storage, or clears it. */
  setSession(token: string | null): Promise<Outcome<void>>;
  /** The oldest thing shared with the app, which then forgets it. */
  takeShared(): Promise<Outcome<SharedThing>>;
  /** Returns a function that stops listening. */
  on<N extends PlatformEventName>(name: N, handler: PlatformEventHandler<N>): () => void;
  /** Call once, after subscribing. Events that arrived earlier are then delivered. */
  ready(): Promise<Outcome<void>>;
}

export const succeeded = <T>(value: T): Outcome<T> => ({ ok: true, value });

export const failed = <T>(reason: FailureReason, message: string): Outcome<T> => ({
  ok: false,
  reason,
  message,
});

/** Why the device itself did not do something, in words for the person. */
export class DeviceRefusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DeviceRefusal';
  }
}

/** For work of several steps, where a refusal ends it. */
export function valueOf<T>(outcome: Outcome<T>): T {
  if (!outcome.ok) throw new DeviceRefusal(outcome.message);
  return outcome.value;
}
