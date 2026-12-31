import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { BridgeHost, BridgeRequest } from './bridge.ts';
import type { BrowserHost } from './browser.ts';
import { createPlatform, type Outcome, type Platform } from './index.ts';

/** The recorded contract, which the Swift frame's own tests read too. */
const FIXTURES = new URL('../../../../tests/contracts/i13/', import.meta.url);

interface MethodFixture {
  name: string;
  request: BridgeRequest;
  responses: Record<string, { result?: unknown; error?: { code: string } }>;
}
interface EventFixture {
  name: string;
  event: { v: number; event: string; data: object };
}

const read = (file: string): unknown => JSON.parse(readFileSync(new URL(file, FIXTURES), 'utf8'));
const files = readdirSync(FIXTURES);
const isEvent = (file: string) => file.startsWith('event.');
const methods = files.filter((file) => !isEvent(file)).map((file) => read(file) as MethodFixture);
const events = files.filter(isEvent).map((file) => read(file) as EventFixture);

const methodNamed = (name: string): MethodFixture => {
  const found = methods.find((method) => method.name === name);
  if (!found) throw new Error(`no fixture for ${name}`);
  return found;
};

function storage(): BrowserHost['localStorage'] {
  const kept = new Map<string, string>();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  };
}

function browserHost(over: Partial<BrowserHost> = {}): BrowserHost {
  return {
    document: Object.assign(new EventTarget(), { visibilityState: 'visible' as const }),
    navigator: {},
    localStorage: storage(),
    open: vi.fn(),
    ...over,
  };
}

/** A frame that answers every request with the named recorded response, or stays silent. */
function framed(
  responseName: string | null,
  over: Partial<BrowserHost> = {},
  fixture?: MethodFixture,
) {
  const requests: BridgeRequest[] = [];
  const host: BridgeHost & BrowserHost = browserHost(over);
  host.webkit = {
    messageHandlers: {
      bridge: {
        postMessage(request) {
          requests.push(request);
          const { responses } = fixture ?? methodNamed(request.method);
          const response = responseName && responses[responseName];
          if (response) host.__bridge?.receive({ ...response, id: request.id });
        },
      },
    },
  };
  return { platform: createPlatform(host), requests, host };
}

const params = (name: string) => methodNamed(name).request.params;

/** Calls the platform with exactly what the fixture's request carries. */
const calls: Record<string, (platform: Platform) => Promise<unknown>> = {
  info: (p) => p.info(),
  'notify.requestPermission': (p) => p.requestNotificationPermission(),
  'notify.schedule': (p) => {
    const { cook, alerts } = params('notify.schedule');
    return p.scheduleAlerts(cook as string, alerts as Parameters<Platform['scheduleAlerts']>[1]);
  },
  'notify.register': (p) => p.registerForPush(),
  speak: (p) => p.speak(params('speak')['id'] as string, params('speak')['text'] as string),
  'alerts.aloud': (p) => p.setAloud(params('alerts.aloud')['on'] as boolean),
  'cook.active': (p) => p.setCookActive(params('cook.active')['active'] as boolean),
  'reminders.add': (p) => {
    const { list, items } = params('reminders.add');
    return p.addReminders(list as string, items as string[]);
  },
  openExternal: (p) => p.openExternal(params('openExternal')['url'] as string),
  'session.set': (p) => p.setSession(params('session.set')['token'] as string),
  'share.take': (p) => p.takeShared(),
  ready: (p) => p.ready(),
};

const callFor = (name: string) => {
  const call = calls[name];
  if (!call) throw new Error(`the site has no call for ${name}`);
  return call;
};

describe('inside the frame', () => {
  test.each(methods)('$name sends the recorded request and returns the result', async (fixture) => {
    const { platform, requests } = framed('ok', {}, fixture);
    const { method } = fixture.request;
    const answer = await callFor(method)(platform);
    expect(requests).toEqual([fixture.request]);
    const result = fixture.responses['ok']?.result;
    expect(answer).toEqual(method === 'info' ? result : { ok: true, value: result });
  });

  const refusals = methods.flatMap(({ name, responses }) =>
    Object.entries(responses)
      .filter(([key, { error }]) => error && key !== 'unsupported')
      .map(([key]) => ({ name, key })),
  );

  test.each(refusals)('$name reports $key and does not fall back', async ({ name, key }) => {
    const open = vi.fn();
    const outcome = (await callFor(name)(framed(key, { open }).platform)) as Outcome<unknown>;
    const reason = ['denied', 'unavailable'].includes(key) ? key : 'failed';
    expect(outcome).toMatchObject({ ok: false, reason });
    expect(open).not.toHaveBeenCalled();
  });

  test('a method an old frame lacks is done by the browser', async () => {
    const open = vi.fn();
    const { platform } = framed('unsupported', { open });
    expect(await callFor('openExternal')(platform)).toEqual({ ok: true, value: { opened: true } });
    expect(open).toHaveBeenCalledOnce();
  });

  test('an app too old to turn its voice off says so, and is not thought to be quiet', async () => {
    const { platform, host } = framed('unsupported');
    expect(await callFor('alerts.aloud')(platform)).toMatchObject({ reason: 'unavailable' });
    expect(host.localStorage.getItem('alerts-aloud')).toBeNull();
  });

  test('an interrupted sentence and a missing app are told apart from success', async () => {
    expect(await callFor('speak')(framed('interrupted').platform)).toMatchObject({
      value: { spoke: false },
    });
    expect(await callFor('openExternal')(framed('notInstalled').platform)).toMatchObject({
      value: { opened: false },
    });
  });

  test.each(events)('$name reaches whoever listens, until they stop', ({ name, event }) => {
    const { platform, host } = framed('ok');
    const heard = vi.fn();
    const stop = platform.on(name as Parameters<Platform['on']>[0], heard);
    host.__bridge?.receive(event);
    stop();
    host.__bridge?.receive(event);
    expect(heard.mock.calls).toEqual([[event.data]]);
  });

  test('messages it does not understand are ignored', () => {
    const { host } = framed('ok');
    for (const message of [null, 'text', {}, { v: 2, id: '1' }, { v: 1, id: 'unknown' }]) {
      expect(() => host.__bridge?.receive(message)).not.toThrow();
    }
  });
});

describe('a frame that does not answer', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  test('info falls back, and other calls say they failed', async () => {
    const { platform } = framed(null);
    const info = platform.info();
    const opened = callFor('openExternal')(platform);
    await vi.runAllTimersAsync();
    expect(await info).toMatchObject({ bridge: null, device: 'browser' });
    expect(await opened).toMatchObject({ ok: false, reason: 'failed' });
  });

  test('a question for the person waits as long as they take', async () => {
    const { platform, requests, host } = framed(null);
    const asked = platform.requestNotificationPermission();
    await vi.advanceTimersByTimeAsync(600_000);
    host.__bridge?.receive({ v: 1, id: requests[0]?.id, result: { state: 'denied' } });
    expect(await asked).toEqual({ ok: true, value: { state: 'denied' } });
  });
});

describe('in a plain browser', () => {
  test('alerts are read out only once somebody has asked for it', async () => {
    const platform = createPlatform(browserHost());
    expect(await platform.info()).toMatchObject({ aloud: false });
    await platform.setAloud(true);
    expect(await platform.info()).toMatchObject({ aloud: true });
  });

  test('what only the app can do says so', async () => {
    const platform = createPlatform(browserHost());
    for (const name of ['notify.requestPermission', 'notify.schedule', 'reminders.add', 'speak']) {
      expect(await callFor(name)(platform)).toMatchObject({ ok: false, reason: 'unavailable' });
    }
  });

  test('the screen is held on during a cook, and again after the page was hidden', async () => {
    const release = vi.fn(() => Promise.resolve());
    const locks: { released: boolean }[] = [];
    const request = vi.fn(() => {
      const lock = { released: false, release };
      locks.push(lock);
      return Promise.resolve(lock as unknown as WakeLockSentinel);
    });
    const host = browserHost({ navigator: { wakeLock: { request } } });
    const platform = createPlatform(host);

    await platform.setCookActive(true);
    for (const lock of locks) lock.released = true;
    (host.document as unknown as EventTarget).dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));

    await platform.setCookActive(false);
    expect(release).toHaveBeenCalledOnce();
  });

  test('a cook that ends while the screen is being held lets it go', async () => {
    const release = vi.fn(() => Promise.resolve());
    const lock = Promise.withResolvers<WakeLockSentinel>();
    const wakeLock = { request: () => lock.promise };
    const platform = createPlatform(browserHost({ navigator: { wakeLock } }));
    const started = platform.setCookActive(true);
    await platform.setCookActive(false);
    lock.resolve({ released: false, release } as unknown as WakeLockSentinel);
    await started;
    expect(release).toHaveBeenCalledOnce();
  });
});
