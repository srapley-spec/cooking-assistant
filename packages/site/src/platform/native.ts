import { BridgeClient, BridgeError } from './bridge.ts';
import {
  failed,
  succeeded,
  type FailureReason,
  type Outcome,
  type Platform,
  type PlatformEventHandler,
  type PlatformEventName,
  type PlatformInfo,
} from './types.ts';

/** How long to wait for calls that never show the person a prompt. */
export interface BridgeLimits {
  infoMs: number;
  callMs: number;
}

export const DEFAULT_LIMITS: BridgeLimits = { infoMs: 2_000, callMs: 10_000 };

const REASONS: Record<string, FailureReason> = { denied: 'denied', unavailable: 'unavailable' };

const TOO_OLD = 'This version of the app cannot turn the voice off.';

/**
 * The Swift frame. A method an older frame does not have falls back to the browser's own version;
 * any other error is reported, so a refusal is never hidden behind a fallback.
 */
export function createNativePlatform(
  bridge: BridgeClient,
  fallback: Platform,
  limits: BridgeLimits = DEFAULT_LIMITS,
): Platform {
  async function ask<T>(
    method: string,
    params: Record<string, unknown>,
    otherwise: () => Promise<Outcome<T>>,
    limitMs?: number,
  ): Promise<Outcome<T>> {
    try {
      return succeeded((await bridge.call(method, params, limitMs)) as T);
    } catch (error) {
      if (!(error instanceof BridgeError)) throw error;
      if (error.code === 'unsupported') return otherwise();
      return failed(REASONS[error.code] ?? 'failed', error.message);
    }
  }

  const { callMs } = limits;

  return {
    speaksScheduledAlerts: true,
    // The web view asks the device by itself, so the frame has no part in it.
    passkeys: fallback.passkeys,
    share: fallback.share,
    async info() {
      try {
        return (await bridge.call('info', {}, limits.infoMs)) as PlatformInfo;
      } catch {
        return fallback.info();
      }
    },
    requestNotificationPermission: () =>
      ask('notify.requestPermission', {}, () => fallback.requestNotificationPermission()),
    scheduleAlerts: (cook, alerts) =>
      ask('notify.schedule', { cook, alerts }, () => fallback.scheduleAlerts(cook, alerts), callMs),
    registerForPush: () => ask('notify.register', {}, () => fallback.registerForPush(), callMs),
    speak: (id, text) => ask('speak', { id, text }, () => fallback.speak(id, text)),
    // Not left to the browser when an old app lacks it: the app would go on speaking.
    setAloud: (on) =>
      ask('alerts.aloud', { on }, () => Promise.resolve(failed('unavailable', TOO_OLD)), callMs),
    chime: () => fallback.chime(),
    setCookActive: (active) =>
      ask('cook.active', { active }, () => fallback.setCookActive(active), callMs),
    addReminders: (list, items) =>
      ask('reminders.add', { list, items }, () => fallback.addReminders(list, items)),
    openExternal: (url) => ask('openExternal', { url }, () => fallback.openExternal(url), callMs),
    setSession: (token) => ask('session.set', { token }, () => fallback.setSession(token), callMs),
    takeShared: () => ask('share.take', {}, () => fallback.takeShared(), callMs),
    on: <N extends PlatformEventName>(name: N, handler: PlatformEventHandler<N>) =>
      bridge.listen(name, (data) => (handler as (data: unknown) => void)(data)),
    ready: () => ask('ready', {}, () => fallback.ready(), callMs),
  };
}
