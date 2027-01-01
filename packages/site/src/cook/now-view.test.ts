import type { CookState, CookStep, ProbeState } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import type { LiveCook } from '../live/cook-connection.ts';
import { asOfNow } from './as-of-now.ts';
import { toNowView, type NowView } from './now-view.ts';

const HEARD_AT = 1_000;
const MINUTE = 60_000;

const step = (over: Partial<CookStep>): CookStep => ({
  id: 'one',
  recipeId: null,
  text: 'Do it',
  start: '2027-01-03T14:00:00Z',
  end: '2027-01-03T14:30:00Z',
  kind: 'action',
  estimated: false,
  changed: false,
  status: 'due',
  ...over,
});
const probe = (over: Partial<ProbeState>): ProbeState => ({
  number: 1,
  label: 'Joint',
  value: 40,
  at: '2027-01-03T14:00:00Z',
  target: 48,
  forecast: null,
  stepId: 'one',
  behindMinutes: null,
  holdSafety: null,
  stale: false,
  ...over,
});
const live = (cook: Partial<CookState>, link: LiveCook['link'] = 'live'): LiveCook => ({
  link,
  heardAt: HEARD_AT,
  cook: {
    v: 1,
    id: 'c',
    mode: 'home',
    degraded: false,
    finished: false,
    prepOnly: false,
    now: '2027-01-03T14:00:00Z',
    courses: [],
    shiftMinutes: 0,
    behindMinutes: 0,
    problems: [],
    unconfirmed: [],
    steps: [],
    probes: [],
    ovens: [],
    alerts: [],
    speaker: { on: true },
    changes: [],
    rules: {
      overdueAfterMinutes: 2,
      hotHolding: null,
      alerts: { title: 'Time to act', mergeWindowSeconds: 30 },
    },
    ...cook,
  },
});
const stepsOf = (state: LiveCook, deviceNow = HEARD_AT) => {
  const view = toNowView(asOfNow(state, deviceNow, []));
  if (view.kind !== 'steps') throw new Error(`expected steps, got "${view.text}"`);
  return view satisfies NowView;
};

test('time counts on between messages, by this device’s clock but from the Worker’s time', () => {
  const state = live({ steps: [step({ start: '2027-01-03T14:10:00Z', status: 'not-started' })] });
  expect(stepsOf(state).next?.away).toBe('In 10 minutes');
  expect(stepsOf(state, HEARD_AT + 4 * MINUTE).next?.away).toBe('In 6 minutes');
  expect(stepsOf(state, HEARD_AT - 4 * MINUTE).next?.away).toBe('In 10 minutes');
});

test('a timer counts to its end, and a probe step’s end is marked as a guess', () => {
  const timer = stepsOf(live({ steps: [step({ kind: 'fixed', status: 'under-way' })] })).current;
  expect(timer).toMatchObject({ away: 'In 30 minutes' });
  const roast = stepsOf(
    live({ steps: [step({ kind: 'probe', status: 'under-way', estimated: true })] }),
  ).current;
  expect(roast?.clock).toMatch(/^~/);
});

test('a step that waits for a probe is never given an exact time', () => {
  const joint = step({ id: 'joint', kind: 'probe', status: 'under-way', estimated: true });
  const later = { start: '2027-01-03T14:10:00Z', status: 'not-started' } as const;
  const carve = step({ id: 'carve', after: ['joint'], estimated: true, ...later });
  const view = stepsOf(live({ steps: [joint, carve] }));
  expect(view.next?.clock).toMatch(/^~/);
  expect(view.quiet).toMatch(/^Nothing to do until ~/);
  const sure = stepsOf(live({ steps: [step(later)] }));
  expect(sure.quiet).toMatch(/^Nothing to do until \d/);
});

test('food kept hot that has cooled too far is said before anything else about the probe', () => {
  const message = '49°C is below the 50°C that food kept hot must stay at';
  const holdSafety = { state: 'dropped', since: '2027-01-03T13:50:00Z', message } as const;
  const [tile] = stepsOf(live({ probes: [probe({ holdSafety, stale: true })] })).probes;
  expect(tile).toMatchObject({ unsafe: true });
  expect(tile?.meaning).toContain(message);
});

test('a timer that has not begun shows when to begin it, not when it ends', () => {
  const coming = step({ kind: 'hold', status: 'not-started', start: '2027-01-03T14:10:00Z' });
  expect(stepsOf(live({ steps: [coming] })).next?.away).toBe('In 10 minutes');
});

test('an old state is never shown as if it were live', () => {
  expect(stepsOf(live({}, 'lost')).notice).toContain('Not connected since');
  expect(stepsOf(live({}, 'connecting')).notice).toContain('may have changed');
  const roast = step({ kind: 'probe', probes: [{ number: 1, label: 'Joint', target: 48 }] });
  expect(stepsOf(live({ degraded: true, steps: [roast] })).notice).toContain('by hand');
  expect(stepsOf(live({})).notice).toBeNull();
});

test('a kitchen that says nothing is worth no warning where nothing is cooked to a temperature', () => {
  expect(stepsOf(live({ degraded: true, steps: [step({})] })).notice).toBeNull();
});

const forecast = { eta: '2027-01-03T14:20:00Z', ratePerMinute: 1, confidence: 'high' } as const;
const over = { ...forecast, eta: '2027-01-03T12:00:00Z' };
const hold = { minimum: 48, minutes: 2 };

test.each<[string, Partial<ProbeState>, string]>([
  ['a forecast', { forecast }, 'to reach 48°C.'],
  ['a late forecast', { forecast, behindMinutes: 4 }, 'to reach 48°C, 4 minutes late.'],
  ['an early forecast', { forecast: { ...forecast, confidence: 'low' } }, 'Too early to be sure'],
  ['no forecast', {}, 'Check by hand'],
  ['target reached', { value: 48 }, 'Reached 48°C'],
  ['a hold to come', { forecast, hold }, 'to reach 48°C and stay hot for 2 minutes.'],
  ['a hold under way', { value: 48, forecast, hold }, 'Not ready yet. Keep it at 48°C or above'],
  ['target reached and no hold', { value: 48, forecast }, 'Reached 48°C'],
  ['a hold that is over', { value: 48, forecast: over, hold }, 'Reached 48°C'],
  ['an old reading', { stale: true }, 'No reading since'],
  ['no reading', { value: null, at: null }, 'No reading yet'],
])('a probe with %s says what it means', (_, over, meaning) => {
  const [tile] = stepsOf(live({ probes: [probe(over)] })).probes;
  expect(tile?.meaning).toContain(meaning);
});

test('what is done beforehand says so, and that the meal is still to come', () => {
  expect(stepsOf(live({ prepOnly: true, courses: [] })).serving).toBe('Prep');
  const over = toNowView(live({ prepOnly: true, finished: true }), 0);
  expect(over).toMatchObject({ text: 'This prep has finished.' });
});

test('every way of having no steps has its own words', () => {
  const none = (link: LiveCook['link']) => toNowView({ link, cook: null, heardAt: 0 });
  expect(none('idle')).toMatchObject({ text: 'Nothing is cooking.' });
  expect(none('lost')).toMatchObject({ text: expect.stringContaining('Trying again') as string });
  expect(toNowView(live({ finished: true }))).toMatchObject({ kind: 'message' });
  expect(stepsOf(live({ steps: [step({ status: 'done' })] })).quiet).toContain('finished');
});

test('at the cook’s own pace the step in hand has no time of day, and a running timer is not it', () => {
  const rules = { ...live({}).cook?.rules, pace: 'own' } as CookState['rules'];
  const begun = { startedAt: '2027-01-03T14:00:00Z', timeSet: true as const };
  const simmer = step({ id: 'simmer', kind: 'fixed', status: 'under-way', ...begun });
  const serve = step({ id: 'serve', status: 'not-started', text: 'Serve' });
  const view = stepsOf(live({ rules, steps: [simmer, serve] }));
  expect(view.current).toMatchObject({ id: 'serve', clock: '', away: 'When you are ready' });
  expect(view.next).toBeNull();
  const waiting = stepsOf(live({ rules, steps: [simmer] }));
  expect(waiting.current).toBeNull();
  expect(waiting.quiet).toBe('Nothing to do until a timer ends.');
});

test('the warning stays while a joint that reached its temperature is rested with its probe in', () => {
  const probes = [{ number: 1, label: 'Joint', target: 48 }];
  const marked = { mark: 'done', at: '2027-01-03T13:30:00Z', by: 'sam' } as const;
  const reachedAt = '2027-01-03T13:00:00Z';
  const reached = step({ kind: 'probe', probes, status: 'done', reachedAt, marked });
  const rest = step({ id: 'rest', kind: 'hold', probes, status: 'under-way' });
  expect(stepsOf(live({ degraded: true, steps: [reached, rest] })).notice).toContain('by hand');
  const over = { ...rest, status: 'done' as const, marked };
  expect(stepsOf(live({ degraded: true, steps: [reached, over] })).notice).toBeNull();
});
