import { describe, expect, test } from 'vitest';
import ownPace from '../../../../tests/contracts/i2/states/own-pace.json' with { type: 'json' };
import running from '../../../../tests/contracts/i2/states/running.json' with { type: 'json' };
import { carryOn, extendCurves } from './index.ts';
import type { CookState, ProbeState } from './types.ts';

const state = running as CookState;
const at = (minute: number) => `2027-01-03T12:${String(minute).padStart(2, '0')}:00.000Z`;
const statusOf = (cook: CookState, id: string) => cook.steps.find((step) => step.id === id)?.status;
const CHOP = 'example-vegetables/chop';
const STEAM = 'example-vegetables/steam';

describe('carryOn', () => {
  test('timers start and end by themselves, and the late ones are listed', () => {
    expect(statusOf(carryOn(state, at(20)), STEAM)).toBe('under-way');
    expect(statusOf(carryOn(state, at(27)), STEAM)).toBe('due');
    const late = carryOn(state, at(28));
    expect(statusOf(late, STEAM)).toBe('overdue-unconfirmed');
    expect(late.unconfirmed).toContain(STEAM);
    expect(late.now).toBe(at(28));
  });

  test('an offer to eat sooner lasts a moment, and goes when something is marked here', () => {
    const early = { ...state, now: at(6), soonerMinutes: 20 };
    expect(carryOn(early, at(7)).soonerMinutes).toBe(20);
    expect(carryOn(early, at(9))).not.toHaveProperty('soonerMinutes');
    const mark = { mark: 'done', at: at(6), by: 'this device' } as const;
    expect(carryOn(early, at(6), [{ stepId: CHOP, mark }])).not.toHaveProperty('soonerMinutes');
  });

  test('a mark made here shows at once, and one taken back goes', () => {
    const mark = { mark: 'done', at: at(6), by: 'this device' } as const;
    const done = carryOn(state, at(6), [{ stepId: CHOP, mark }]);
    expect(done.steps.find(({ id }) => id === CHOP)).toMatchObject({
      status: 'done',
      marked: mark,
    });
    const undone = carryOn(done, at(6), [{ stepId: CHOP, mark: null }]);
    expect(statusOf(undone, CHOP)).toBe('due');
    expect(undone.steps.find(({ id }) => id === CHOP)).not.toHaveProperty('marked');
  });

  test('a mark changed here to another keeps the place the step had before the first', () => {
    const was = { at: at(3), begun: false };
    const steps = state.steps.map((step) =>
      step.id === CHOP
        ? { ...step, marked: { mark: 'done' as const, at: at(6), by: 'shared', was } }
        : step,
    );
    const mark = { mark: 'skipped', at: at(20), by: 'this device' } as const;
    const changed = carryOn({ ...state, steps }, at(20), [{ stepId: CHOP, mark }]);
    expect(changed.steps.find(({ id }) => id === CHOP)?.marked).toEqual({ ...mark, was });
  });

  test('what waits for a probe is held back until someone says it is done, then follows it', () => {
    const joint = state.steps.find(({ kind }) => kind === 'probe');
    const waiting = state.steps.find(({ after }) => joint && after?.includes(joint.id));
    if (!joint || !waiting) throw new Error('The example needs a step that waits for a probe');
    const late = new Date(Date.parse(waiting.start) + 10 * 60_000).toISOString();
    expect(statusOf(carryOn(state, late), waiting.id)).toBe('not-started');
    const mark = { mark: 'done', at: late, by: 'this device' } as const;
    const after = carryOn(state, late, [{ stepId: joint.id, mark }]);
    const moved = after.steps.find(({ id }) => id === waiting.id);
    expect(Date.parse(moved?.start ?? '')).toBe(Date.parse(late));
    expect(after.steps.filter(({ estimated }) => estimated)).toEqual([]);
    expect(moved?.status).not.toBe('not-started');
  });
});

const done = (stepId: string, minute: number) => ({
  stepId,
  mark: { mark: 'done', at: at(minute), by: 'this device' } as const,
});
const forStep = (cook: CookState, id: string) =>
  cook.alerts.filter(({ stepIds }) => stepIds.includes(id));

describe('the alerts of a device with marks of its own', () => {
  test('with no marks here they are left as the Worker sent them', () => {
    expect(carryOn(state, at(20)).alerts).toBe(state.alerts);
  });

  test('a step marked here is no longer announced, and the others keep their ids', () => {
    const { alerts } = carryOn(state, at(7), [done(CHOP, 7)]);
    expect(forStep(state, CHOP)).toHaveLength(1);
    expect(alerts).toEqual(state.alerts.filter(({ stepIds }) => !stepIds.includes(CHOP)));
  });

  test('taking a mark back brings its alert back', () => {
    const marked = carryOn(state, at(7), [done(CHOP, 7)]);
    expect(forStep(carryOn(marked, at(7), [{ stepId: CHOP, mark: null }]), CHOP)).toHaveLength(1);
  });

  test('what was waiting for a probe is announced once the probe’s step is marked', () => {
    const rest = 'example-roast/rest';
    expect(forStep(state, rest)).toEqual([]);
    const [alert] = forStep(carryOn(state, at(20), [done('example-roast/roast', 20)]), rest);
    expect(Date.parse(alert?.due ?? '')).toBeGreaterThan(Date.parse(at(20)));
  });

  test('who has said one is remembered', () => {
    const alerts = state.alerts.map((alert) => ({ ...alert, spokenBy: 'phone' }));
    const carried = carryOn({ ...state, alerts }, at(7), [done(CHOP, 7)]);
    expect(new Set(carried.alerts.map(({ spokenBy }) => spokenBy))).toEqual(new Set(['phone']));
  });
});

describe('what a device with marks of its own does not announce', () => {
  test('one that may never come is not promised', () => {
    // At 6 minutes, a probe that is only going to get there at 10.
    const steps = state.steps.map((step) =>
      step.id === 'example-roast/roast' ? { ...step, reachedAt: at(10) } : step,
    );
    const { alerts } = carryOn({ ...state, steps }, at(6), [done(CHOP, 6)]);
    expect(alerts.flatMap(({ stepIds }) => stepIds)).not.toContain('example-roast/roast');
    expect(alerts.length).toBeGreaterThan(0);
  });

  test('a timer that started a while ago is not announced as starting', () => {
    const steps = state.steps.filter(({ id }) => id !== 'timer-1');
    const later = { ...state, steps, now: at(20), alerts: [] };
    const texts = carryOn(later, at(20), [done(CHOP, 7)]).alerts.map(({ text }) => text);
    expect(texts).not.toContain('Steam the example vegetables.');
    expect(texts).toContain('Take the example vegetables off the heat.');
  });

  test('a request to check a temperature stays until its step is marked', () => {
    const roast = 'example-roast/roast';
    const check = { id: 'check', text: 'Check it.', due: at(18), stepIds: [roast], spokenBy: null };
    const asked = { ...state, alerts: [...state.alerts, check] };
    expect(carryOn(asked, at(7), [done(CHOP, 7)]).alerts).toContainEqual(check);
    expect(carryOn(asked, at(17), [done(roast, 17)]).alerts).not.toContainEqual(check);
  });
});

test('a step the Worker already has as done does not move the others again', () => {
  const mark = { mark: 'done', at: at(6), by: 'phone' } as const;
  const known = {
    ...state,
    steps: state.steps.map((step) => (step.id === CHOP ? { ...step, marked: mark } : step)),
  };
  const again = carryOn(known, at(9), [{ stepId: CHOP, mark: { ...mark, at: at(9) } }]);
  expect(again.steps.map(({ start, end }) => [start, end])).toEqual(
    state.steps.map(({ start, end }) => [start, end]),
  );
});

const probe = (number: number, eta: string | null, over: Partial<ProbeState> = {}): ProbeState => ({
  number,
  label: `Joint ${number}`,
  value: 40,
  at: at(0),
  target: 60,
  forecast: eta === null ? null : { eta, ratePerMinute: 1, confidence: 'high' },
  stepId: 'roast',
  behindMinutes: null,
  holdSafety: null,
  stale: false,
  ...over,
});
describe('extendCurves', () => {
  const first = extendCurves([], [probe(1, null)]);
  test('a reading is added once, and one older than the last is ignored', () => {
    expect(first[0]?.readings).toEqual([{ at: at(0), value: 40 }]);
    expect(extendCurves(first, [probe(1, null)])[0]?.readings).toHaveLength(1);
    const later = extendCurves(first, [probe(1, null, { at: at(1), value: 41 })]);
    expect(later[0]?.readings.map(({ value }) => value)).toEqual([40, 41]);
    expect(extendCurves(later, [probe(1, null)])[0]?.readings).toHaveLength(2);
  });

  test('a probe with nothing to say keeps its curve', () => {
    expect(extendCurves(first, [])).toEqual(first);
    const silent = extendCurves(first, [probe(1, null, { at: null, value: null })]);
    expect(silent[0]?.readings).toHaveLength(1);
  });

  test('a probe moved to something else starts again', () => {
    const moved = extendCurves(first, [probe(1, null, { label: 'Another', at: at(5), value: 20 })]);
    expect(moved).toEqual([
      { number: 1, label: 'Another', target: 60, readings: [{ at: at(5), value: 20 }] },
    ]);
  });
});

describe('carryOn at the cook’s own pace', () => {
  const own = ownPace as CookState;
  const SERVE = 'example-soup/serve';
  const SIMMER = 'example-soup/simmer';

  test('nothing falls due by itself except a timer somebody started', () => {
    const later = carryOn(own, at(59));
    expect(statusOf(later, SERVE)).toBe('not-started');
    expect(statusOf(later, 'example-soup/cool')).toBe('not-started');
    expect(statusOf(later, SIMMER)).toBe('overdue-unconfirmed');
    expect(statusOf(carryOn(own, at(23)), SIMMER)).toBe('under-way');
  });

  test('a mark made here moves nothing else, and the running timer keeps its time', () => {
    const mark = { mark: 'done', at: at(40), by: 'this device' } as const;
    const marked = carryOn(own, at(40), [{ stepId: 'example-soup/cool', mark }]);
    const times = (cook: CookState) => cook.steps.map(({ id, start, end }) => [id, start, end]);
    expect(times(marked)).toEqual(times(own));
    expect(marked.alerts.map(({ stepIds }) => stepIds)).toEqual([[SIMMER]]);
  });
});
