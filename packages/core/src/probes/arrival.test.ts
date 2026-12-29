import { describe, expect, test } from 'vitest';
import { forecastArrival, hasArrived } from './arrival.ts';

const at = (minute: number) => new Date(Date.UTC(2027, 0, 3, 12, minute)).toISOString();
const read = (...points: [number, number][]) =>
  points.map(([minute, value]) => ({ at: at(minute), value }));
const HOLD = { minimum: 70, minutes: 2 };
const aim = (target: number) => ({ target, hold: HOLD });

const CASES: [string, boolean, [number, number][]][] = [
  [
    'has only just got hot enough',
    false,
    [
      [0, 60],
      [1, 70],
    ],
  ],
  [
    'has not been hot enough for long',
    false,
    [
      [0, 60],
      [1, 70],
      [2, 71],
    ],
  ],
  [
    'has been hot enough for long enough',
    true,
    [
      [0, 60],
      [1, 70],
      [2, 71],
      [3, 71],
    ],
  ],
  ['has one reading, however hot', false, [[0, 90]]],
  [
    'dropped below on the way, so it starts again',
    false,
    [
      [0, 71],
      [1, 69.9],
      [2, 71],
      [3, 72],
    ],
  ],
  [
    'has cooled since',
    false,
    [
      [0, 71],
      [5, 72],
      [6, 69],
    ],
  ],
];

describe('whether food is ready', () => {
  test('without a hold, it is as soon as it reaches its target', () => {
    expect(hasArrived(read([0, 60], [1, 70]), { target: 70 })).toBe(true);
    expect(hasArrived(read([0, 60], [1, 69]), { target: 70 })).toBe(false);
    expect(hasArrived([], { target: 70 })).toBe(false);
  });

  test.each(CASES)('with a hold, when it %s: %s', (_, ready, points) => {
    expect(hasArrived(read(...points), aim(70))).toBe(ready);
    expect(hasArrived(read(...points).reverse(), aim(70))).toBe(ready);
  });

  test('the climb to a higher target counts, but the target has to be reached too', () => {
    const climb = read([0, 60], [1, 70], [2, 72], [3, 74], [4, 75]);
    expect(hasArrived(climb, aim(75))).toBe(true);
    expect(hasArrived(climb.slice(0, 4), aim(75))).toBe(false);
  });
});

describe('when food will be ready', () => {
  const climb = read([0, 20], [10, 30], [20, 40], [30, 50], [40, 60]);

  test('is as forecast without a hold, and the hold later with one', () => {
    expect(forecastArrival(climb, { target: 70 })?.eta).toBe(at(50).replace('.000Z', '+00:00'));
    const eta = (target: number) => Date.parse(forecastArrival(climb, aim(target))?.eta ?? '');
    expect(eta(70)).toBe(Date.parse(at(52)));
    // It passes 70 at 50 minutes and is safe at 52, before it gets to 75.
    expect(eta(75)).toBe(Date.parse(at(55)));
  });

  test('counts from when it got hot enough, once it has', () => {
    const hot = [...climb, ...read([50, 70], [51, 70.5])];
    expect(Date.parse(forecastArrival(hot, aim(70))?.eta ?? '')).toBe(Date.parse(at(52)));
  });

  test('is not guessed while the climb is not', () => {
    expect(forecastArrival(climb.slice(0, 1), aim(70))).toBeNull();
  });
});
