import type { DeviceAlerts } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { call, fakeOutside, freshStore, house, startCook, type Client } from '../test/app.ts';
import { passSeconds, startClock } from '../test/clock.ts';

// The example's first timer ends two minutes in.
const FIRST_TIMER = 120;
const SENTENCE = 'The main oven is hot. Put the example roast in.';

let client: Client;
let outside: ReturnType<typeof fakeOutside>;
beforeEach(async () => {
  outside = fakeOutside();
  startClock();
  await freshStore();
  client = await startCook();
  await vi.waitFor(() => expect(outside.nudges()).toHaveLength(1));
  // The oven has to go on at once. The phone says so, which leaves the first timer to test.
  const [oven] = (await client.state()).alerts;
  expect(oven?.text).toBe('Heat the main oven.');
  await client.post('/spoken', { alertId: oven?.id, device: 'phone' });
  outside.sent.length = 0;
});
afterEach(() => vi.useRealTimers());

const heartbeat = () => house('POST', '/ingest/readings', { readings: [] });
const nextToSpeak = () => house('GET', '/speak/next');

/** Moves on while the house keeps in touch, as it does during a cook. */
async function pass(seconds: number) {
  for (let left = seconds; left > 0; left -= 60) {
    await passSeconds(client.cook, Math.min(left, 60));
    expect((await heartbeat()).status).toBe(204);
  }
}
const nudged = (times: number) => vi.waitFor(() => expect(outside.nudges()).toHaveLength(times));

async function deviceAlerts(): Promise<DeviceAlerts> {
  return (await call('GET', '/cooks/active/alerts', { token: client.token })).json();
}

test('a device is given the alerts to come, in order, with stable short ids', async () => {
  const first = await deviceAlerts();
  expect(first).toMatchObject({ v: 1, cook: client.cook });
  expect(first.alerts[0]).toMatchObject({ body: SENTENCE, speak: SENTENCE });
  const times = first.alerts.map(({ at }) => Date.parse(at));
  expect(times).toEqual([...times].sort((a, b) => a - b));
  expect(await deviceAlerts()).toEqual(first);
  for (const { alertId } of first.alerts) expect(alertId.length).toBeLessThan(64);
});

test('the speaker says it when no device has, and the nudge carries nothing', async () => {
  await pass(FIRST_TIMER);
  expect((await nextToSpeak()).status).toBe(204);
  await pass(10);
  await nudged(1);
  const [nudge] = outside.nudges();
  expect(nudge?.method).toBe('POST');
  // Following a redirect would send the request somewhere nobody agreed to.
  expect(nudge?.redirect).toBe('manual');
  expect(await nudge?.body).toBe('');
  expect(new URL(nudge?.url ?? '').search).toBe('');
  expect([...(nudge?.headers.keys() ?? [])]).toEqual([]);

  const next = await (await nextToSpeak()).json<{ id: string }>();
  expect(next).toMatchObject({ v: 1, text: SENTENCE });
  expect(await (await nextToSpeak()).json()).toEqual(next);
  expect((await house('POST', `/speak/${next.id}/spoken`)).status).toBe(204);
  expect((await nextToSpeak()).status).toBe(204);
  const { alerts } = await client.state();
  expect(alerts.find(({ id }) => id === next.id)?.spokenBy).toBe('kitchen speaker');
});

test('a device that spoke in time keeps the speaker quiet', async () => {
  const [first] = (await deviceAlerts()).alerts;
  await pass(FIRST_TIMER);
  const spoken = { alertId: first?.alertId, device: 'phone' };
  expect((await client.post('/spoken', spoken)).status).toBe(204);
  await pass(10);
  expect((await nextToSpeak()).status).toBe(204);
  expect(outside.nudges()).toHaveLength(0);
});

test('an unconfirmed alert is repeated at two and five minutes, then never again', async () => {
  const ids = new Set<string>();
  await pass(FIRST_TIMER);
  for (let second = 0; second < 480; second += 10) {
    await pass(10);
    const response = await nextToSpeak();
    if (response.status === 204) continue;
    const { id, text } = await response.json<{ id: string; text: string }>();
    if (text !== SENTENCE) continue;
    ids.add(id);
    await house('POST', `/speak/${id}/spoken`);
  }
  expect(ids.size).toBe(3);
});

test('a timer that nothing hands over to is announced once, when it starts', async () => {
  await client.post('/shift', { minutes: 10 });
  const texts = (await deviceAlerts()).alerts.map(({ body }) => body);
  // The oven timer still ends on time, so its alert no longer says when to begin roasting.
  expect(texts).toContain('Roast until the probe reaches target.');
  await pass(12 * 60 + 10);
  const spoken = await (await nextToSpeak()).json<{ id: string; text: string }>();
  expect(spoken.text).toBe('Roast until the probe reaches target.');
  await house('POST', `/speak/${spoken.id}/spoken`);
  await pass(120);
  const { alerts } = await client.state();
  expect(alerts.map(({ id }) => id)).not.toContain(spoken.id);
});

test('confirming the step stops everything about it', async () => {
  await pass(FIRST_TIMER + 10);
  expect((await nextToSpeak()).status).toBe(200);
  await client.post(`/steps/${encodeURIComponent('example-roast/heat')}`, { mark: 'done' });
  expect((await nextToSpeak()).status).toBe(204);
});

test('an announcement nobody fetched in time is dropped, not said late', async () => {
  await pass(FIRST_TIMER + 10);
  await pass(60);
  expect((await nextToSpeak()).status).toBe(204);
});

test('switching the speaker off silences it', async () => {
  await client.post('/speaker', { on: false });
  await pass(FIRST_TIMER + 10);
  expect((await nextToSpeak()).status).toBe(204);
  expect(outside.nudges()).toHaveLength(0);
});

test('a nudge the house did not take is tried again', async () => {
  outside = fakeOutside(() => new Response(null, { status: 500 }));
  await pass(FIRST_TIMER + 10);
  await vi.waitFor(() => expect(outside.nudges().length).toBeGreaterThan(0));
  outside = fakeOutside();
  await vi.waitFor(async () => {
    await passSeconds(client.cook, 5);
    expect(outside.nudges().length).toBeGreaterThan(0);
  });
});

test('a home cook that loses the house goes quiet, says so, and recovers', async () => {
  await passSeconds(client.cook, 120);
  expect((await client.state()).degraded).toBe(true);
  await passSeconds(client.cook, 10);
  expect(outside.nudges()).toHaveLength(0);
  await heartbeat();
  expect((await client.state()).degraded).toBe(false);
});

test('an away cook never touches the house', async () => {
  await client.post('/finish');
  outside.sent.length = 0;
  client = await startCook('away');
  await passSeconds(client.cook, FIRST_TIMER + 10);
  // The house asks anyway, while something is due. It is told nothing.
  expect((await client.state()).alerts[0]?.text).toBe(SENTENCE);
  expect((await nextToSpeak()).status).toBe(204);
  expect((await heartbeat()).status).toBe(409);
  expect(await (await house('GET', '/ingest/status')).json()).toEqual({ v: 1, active: false });
  await client.post('/finish');
  expect(outside.nudges()).toHaveLength(0);
});
