import settings from '../config/cook.json';
import { Kept, type KeyValueStorage } from '../live/kept.ts';
import { playChime } from './chime.ts';
import { browserPasskeys } from './passkeys.ts';
import { share, type ShareHost } from './share.ts';
import {
  failed,
  succeeded,
  type Outcome,
  type Platform,
  type PlatformEventHandler,
  type PlatformEventName,
} from './types.ts';

/** The browser features used here, all optional, so tests and old browsers are the same case. */
export interface BrowserHost {
  document: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
  navigator: ShareHost & { wakeLock?: Pick<WakeLock, 'request'> };
  speechSynthesis?: Pick<SpeechSynthesis, 'speak'>;
  SpeechSynthesisUtterance?: new (text: string) => SpeechSynthesisUtterance;
  AudioContext?: new () => AudioContext;
  localStorage: KeyValueStorage;
  open(url: string, target: string, features: string): unknown;
}

const notHere = <T>(what: string): Promise<Outcome<T>> =>
  Promise.resolve(failed('unavailable', `${what} needs the iPhone or iPad app.`));

/** Keeps the screen on while wanted. A browser drops the lock when the page is hidden, so ask again. */
function createScreenLock(host: BrowserHost) {
  let wanted = false;
  let held: WakeLockSentinel | undefined;

  async function hold(): Promise<Outcome<void>> {
    if (!host.navigator.wakeLock)
      return failed('unavailable', 'This browser may let the screen sleep.');
    if (held && !held.released) return succeeded(undefined);
    try {
      const lock = await host.navigator.wakeLock.request('screen');
      if (wanted) held = lock;
      else await lock.release();
      return succeeded(undefined);
    } catch (cause) {
      return failed('failed', String(cause));
    }
  }

  host.document.addEventListener('visibilitychange', () => {
    if (wanted && host.document.visibilityState === 'visible') void hold();
  });

  return async (active: boolean): Promise<Outcome<void>> => {
    wanted = active;
    if (active) return hold();
    const lock = held;
    held = undefined;
    await lock?.release();
    return succeeded(undefined);
  };
}

/** A plain browser: the HomeView, a laptop, or a frame too old to know a method. */
export function createBrowserPlatform(host: BrowserHost): Platform {
  const aloud = new Kept<boolean>(host.localStorage, settings.aloudKey);
  return {
    speaksScheduledAlerts: false,
    passkeys: browserPasskeys,
    share: (title, url) => share(host.navigator, title, url),
    info: () =>
      Promise.resolve({
        bridge: null,
        app: null,
        device: 'browser',
        notifications: 'unavailable',
        reminders: 'unavailable',
        aloud: aloud.read() === true,
      }),
    requestNotificationPermission: () => notHere('Notifications'),
    scheduleAlerts: () => notHere('Notifications'),
    registerForPush: () => notHere('Notifications'),
    speak: (_id, text) => {
      const { speechSynthesis: synthesis, SpeechSynthesisUtterance: Utterance } = host;
      if (!synthesis || !Utterance) return notHere('Speech');
      return new Promise((resolve) => {
        const utterance = new Utterance(text);
        utterance.onend = () => resolve(succeeded({ spoke: true }));
        utterance.onerror = (event) => resolve(failed('failed', event.error));
        synthesis.speak(utterance);
      });
    },
    setAloud: (on) => {
      aloud.write(on);
      return Promise.resolve(succeeded(undefined));
    },
    chime: () => (host.AudioContext ? playChime(new host.AudioContext()) : notHere('Sound')),
    setCookActive: createScreenLock(host),
    addReminders: () => notHere('Reminders'),
    openExternal: (url) => {
      host.open(url, '_blank', 'noopener,noreferrer');
      return Promise.resolve(succeeded({ opened: true }));
    },
    setSession: () => Promise.resolve(succeeded(undefined)),
    takeShared: () => Promise.resolve(succeeded({ text: null, photo: null, left: 0 })),
    on: <N extends PlatformEventName>(name: N, handler: PlatformEventHandler<N>) => {
      if (name !== 'app.foreground') return () => undefined;
      const listener = () => {
        if (host.document.visibilityState === 'visible') (handler as (data: object) => void)({});
      };
      host.document.addEventListener('visibilitychange', listener);
      return () => host.document.removeEventListener('visibilitychange', listener);
    },
    ready: () => Promise.resolve(succeeded(undefined)),
  };
}
