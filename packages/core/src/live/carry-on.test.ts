import { describe, expect, test } from 'vitest';
import running from '../../../../tests/contracts/i2/states/running.json' with { type: 'json' };
import { carryOn, expectedEnd, extendCurves } from './index.ts';
import type { CookState, LiveStep, ProbeState } from './types.ts';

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

  test('what waits for a probe is held back until someone says it is done, then follows it', () => {
    const joint = state.steps.find(({ kind }) => kind === 'probe');
    const waiting = state.steps.find(({ after }) => joint && after?.includes(joint.id));
    if (!joint || !waiting) throw new Error('The example needs a step that waits for a probe');
    const late = new Date(Date.parse(waiting.start) + 10 * 60_000).toISOString();
    expect(statusOf(carryOn(state, late), waiting.id)).toBe('not-started');
    const mark = { mark: 'done', at: late, by: 'this device' } as const;
    const after = carryOn(state, late, [{ stepId: joint.id, mark }]);
    const moved = after.steps.find(({ id }) => id === waiting.id);
    expect(moved?.start).toBe(late);
    expect(Date.parse(moved?.end ?? '') - Date.parse(late)).toBe(
      Date.parse(waiting.end) - Date.parse(waiting.start),
    );
    expect(moved?.status).not.toBe('not-started');
  });
});

const probe = (number: number, eta: string | null, over: Partial<ProbeState> = {}): ProbeState => ({
  number,
  label: `Joint ${number}`,
  value: 40,
  at: at(0),
  target: 60,
  forecast: eta === null ? null : { eta, ratePerMinute: 1, confidence: 'high' },
  stale: false,
  ...over,
});
const roast = (over: Partial<LiveStep> = {}): LiveStep => ({
  id: 'roast',
  recipeId: null,
  text: 'Roast',
  start: at(0),
  end: at(30),
  kind: 'probe',
  changed: false,
  probes: [1, 2].map((number) => ({ number, label: `Joint ${number}`, target: 60 })),
  ...over,
});

describe('expectedEnd', () => {
  test.each([
    [
      'the first probe there ends it',
      roast(),
      [probe(1, at(20)), probe(2, at(15))],
      at(15),
      'forecast',
    ],
    [
      'every probe is needed',
      roast({ allProbes: true }),
      [probe(1, at(20)), probe(2, at(15))],
      at(20),
      'forecast',
    ],
    [
      'one of those needed has no forecast',
      roast({ allProbes: true }),
      [probe(1, at(20)), probe(2, null)],
      at(30),
      'plan',
    ],
    [
      'the forecast is from an old reading',
      roast(),
      [probe(1, at(20), { stale: true })],
      at(30),
      'plan',
    ],
    ['it is already there', roast({ reachedAt: at(12) }), [probe(1, at(20))], at(12), 'clock'],
    ['it is a timer', roast({ kind: 'fixed' }), [probe(1, at(20))], at(30), 'clock'],
  ])('when %s', (_name, step, probes, end, basis) => {
    expect(expectedEnd(step, probes)).toEqual({ at: end, basis });
  });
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
