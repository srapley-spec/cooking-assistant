import { describe, expect, test } from 'vitest';
import curves from '../../../../tests/fixtures/core/probe-curves.json' with { type: 'json' };
import { foodSafety } from '../../../../tests/fixtures/index.ts';
import { forecast, scheduleDrift, type Reading } from './forecast.ts';
import { holdSafety } from './hold-safety.ts';

const at = (clock: string) => `2031-01-05T${clock}:00+00:00`;
const minuteOf = (iso: string) => Date.parse(iso) / 60_000;
/** One reading every ten minutes from noon. */
const every10 = (...values: number[]): Reading[] =>
  values.map((value, index) => ({ at: at(`12:${String(index * 10).padStart(2, '0')}`), value }));

/** When the recorded curve crossed its target, between the readings either side. */
function crossed(readings: Reading[], target: number): number {
  const after = readings.findIndex(({ value }) => value >= target);
  const [a, b] = [readings[after - 1], readings[after]];
  if (!a || !b) throw new Error('never reached');
  const share = (target - a.value) / (b.value - a.value);
  return minuteOf(a.at) + share * (minuteOf(b.at) - minuteOf(a.at));
}

describe.each(curves.cooking)('the recorded $name', ({ readings, target }) => {
  const before = readings.filter(({ value }) => value < target);
  const made = before.map((_, index) => forecast(before.slice(0, index + 1), target));
  const missBy = made.flatMap((found) =>
    found ? [{ ...found, minutes: Math.abs(minuteOf(found.eta) - crossed(readings, target)) }] : [],
  );

  test('is not forecast at first, and then always is', () => {
    expect(made[0]).toBeNull();
    const first = made.findIndex((found) => found !== null);
    expect(first).toBeGreaterThan(0);
    expect(made.slice(first)).not.toContain(null);
  });

  test('is forecast within 20 minutes, and within 3 with high confidence', () => {
    for (const { minutes, confidence } of missBy) {
      expect(minutes).toBeLessThanOrEqual(confidence === 'high' ? 3 : 20);
    }
    expect(missBy.length).toBeGreaterThan(1);
  });
});

test('most recorded cooks reach a high-confidence forecast before they finish', () => {
  const reached = curves.cooking.filter(({ readings, target }) => {
    const before = readings.filter(({ value }) => value < target);
    return forecast(before, target)?.confidence === 'high';
  });
  expect(reached).toHaveLength(3);
});

describe('forecast', () => {
  test('a steady climb is forecast exactly, in the readings’ own time zone', () => {
    expect(forecast(every10(20, 30, 40, 50), 60)).toEqual({
      eta: at('12:40'),
      ratePerMinute: 1,
      confidence: 'low',
    });
    const [a, b] = [20, 50].map((value, hour) => ({
      at: `2031-01-05T1${hour}:00:00+01:00`,
      value,
    }));
    expect(a && b && forecast([a, b], 60)?.eta).toBe('2031-01-05T11:20:00+01:00');
  });

  test('nothing is said with no readings, one, a falling one, or too early', () => {
    expect(forecast([], 60)).toBeNull();
    expect(forecast(every10(20), 60)).toBeNull();
    expect(forecast(every10(20, 50, 45, 40), 60)).toBeNull();
    expect(forecast(every10(20, 25, 30), 60)).toBeNull();
  });

  test('a probe that has stalled, then flickers up a little, has no finish', () => {
    const seconds = (count: number, value: (index: number) => number) =>
      Array.from({ length: count }, (_, index) => value(index));
    const every10Seconds = (values: number[]): Reading[] =>
      values.map((value, index) => ({
        at: new Date(Date.parse(at('12:00')) + index * 10_000).toISOString().replace('.000', ''),
        value,
      }));
    for (const level of [30, 45, 58.9]) {
      const climb = seconds(360, (index) => 5 + ((level - 5) * index) / 360);
      const stall = seconds(360, () => level);
      expect(forecast(every10Seconds(climb), 60)?.ratePerMinute ?? 1).toBeGreaterThan(0.3);
      expect(forecast(every10Seconds([...climb, ...stall, level + 0.1]), 60)).toBeNull();
    }
    expect(forecast(every10(20, 50, 50, 50, 50, 50.1), 60)).toBeNull();
  });

  test('readings out of order, repeated or broken change nothing', () => {
    const tidy = every10(20, 30, 40, 50);
    const untidy = [...tidy, ...tidy, { at: at('12:15'), value: Number.NaN }].reverse();
    expect(forecast(untidy, 60)).toEqual(forecast(tidy, 60));
  });

  test('at or above target, it is there now', () => {
    expect(forecast(every10(20, 60), 60)).toMatchObject({ eta: at('12:10'), confidence: 'high' });
  });

  test('drift is minutes behind the plan, and negative when ahead', () => {
    expect(scheduleDrift({ eta: at('12:40') }, { end: at('12:30') })).toBe(10);
    expect(scheduleDrift({ eta: at('12:25') }, { end: at('12:30') })).toBe(-5);
  });
});

describe('food kept hot', () => {
  const rule = foodSafety.hotHolding ?? { minimum: 0, source: '' };

  test('has dropped once its latest reading is below the line, since the first that was', () => {
    expect(holdSafety(every10(70, 59, 61, 59.5, 58), rule)).toEqual({
      state: 'dropped',
      since: at('12:30'),
      message: '58°C is below the 60°C that food kept hot must stay at',
    });
  });

  test('is hot on the line, and has not dropped if it was never there', () => {
    expect(holdSafety(every10(70, 60), rule)).toEqual({ state: 'hot' });
    expect(holdSafety(every10(50, 55), rule)).toEqual({ state: 'never-hot' });
    expect(holdSafety([], rule)).toBeNull();
  });

  describe('and it fell fast', () => {
    type Row = [seconds: number, value: number, typed?: boolean];
    const says = (rows: Row[]) =>
      holdSafety(
        rows.map(([seconds, value, typed]) => ({
          at: new Date(Date.parse(at('12:00')) + seconds * 1000).toISOString(),
          value,
          ...(typed && { typed }),
        })),
        rule,
      )?.message;
    const minutely = (...values: number[]): Row[] =>
      values.map((value, minute) => [minute * 60, value]);
    const OUT = /may be out: check the food by hand$/;
    const pulled = [81.4, 64, 46.7, 36.8, 30.9];

    test('gives the danger first, then says that the probe may be out', () => {
      expect(says(minutely(...pulled))).toMatch(/^30\.9°C is below the 60°C /);
      expect(says(minutely(...pulled))).toMatch(OUT);
      const lying = Array.from({ length: 30 }, () => 20);
      expect(says(minutely(...pulled, 24, 21, ...lying))).toMatch(OUT);
    });

    test.each<[string, Row[]]>([
      [
        'a temperature typed in after a silence',
        [
          [0, 75],
          [180, 58, true],
        ],
      ],
      [
        'one typed in seconds later',
        [
          [0, 60.4],
          [5, 59, true],
        ],
      ],
      [
        'two readings seconds apart as food cools',
        [
          [0, 60.1],
          [2, 59.9],
          [60, 59.5],
        ],
      ],
      ['a probe put back in warmer food', minutely(81.4, 64, 46.7, 45, 50, 50.2)],
      ['a probe put back that settles', minutely(81.4, 64, 52, 50.4, 50.1, 50, 50, 50, 50, 50)],
    ])('does not say so of %s', (_, rows) => {
      expect(says(rows)).toMatch(/must stay at$/);
    });
  });

  test('the recorded rest stayed above 60, and would have dropped below 63 by the end', () => {
    const { readings } = curves.resting;
    expect(holdSafety(readings, rule)?.state).toBe('hot');
    expect(holdSafety(readings, { ...rule, minimum: 63 })?.since).toBe(at('15:21'));
  });
});

test('a real probe’s climb, one reading a minute, is forecast half an hour ahead and never far out', () => {
  const { readings, target } = curves.frequent;
  const finish = crossed(readings, target);
  const before = readings.filter(({ value }) => value < target);
  const made = before.flatMap(({ at: when }, index) => {
    const found = forecast(before.slice(0, index + 1), target);
    return found ? [{ left: finish - minuteOf(when), out: minuteOf(found.eta) - finish }] : [];
  });
  expect(made[0]?.left).toBeGreaterThan(30);
  expect(Math.max(...made.map(({ out }) => Math.abs(out)))).toBeLessThan(7);
  const last10 = made.filter(({ left }) => left <= 10);
  expect(Math.max(...last10.map(({ out }) => Math.abs(out)))).toBeLessThan(3.5);
});
