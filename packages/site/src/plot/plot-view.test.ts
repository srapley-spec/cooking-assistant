import type { ProbeCurve, ProbeState } from '@cooking-assistant/core';
import { describe, expect, test } from 'vitest';
import { PLOT, toPlotView } from './plot-view.ts';
import { chooseStep, linear, multiples, spread } from './scale.ts';

const MINUTE = 60_000;
const START = Date.parse('2027-01-03T12:00:00Z');
const at = (minute: number) => new Date(START + minute * MINUTE).toISOString();
const curve = (number: number, values: number[], target = 60): ProbeCurve => ({
  number,
  label: `Joint ${number}`,
  target,
  readings: values.map((value, index) => ({ at: at(index * 10), value })),
});
const probe = (number: number, eta: string, over: Partial<ProbeState> = {}): ProbeState => ({
  number,
  label: `Joint ${number}`,
  value: 40,
  at: at(20),
  target: 60,
  forecast: { eta, ratePerMinute: 1, confidence: 'high' },
  stepId: 'roast',
  behindMinutes: null,
  holdSafety: null,
  stale: false,
  ...over,
});
const now = START + 20 * MINUTE;
const draw = (curves: ProbeCurve[], probes: ProbeState[] = []) => {
  const view = toPlotView({ curves, probes, now });
  if (!view) throw new Error('nothing was drawn');
  return view;
};

describe('scales', () => {
  test('a range with no size does not divide by zero', () => {
    expect(linear([5, 5], [0, 100])(5)).toBe(0);
  });
  test('the smallest step that is not too crowded', () => {
    expect(chooseStep(100, [10, 20, 50], 5)).toBe(20);
    expect(chooseStep(1000, [10, 20, 50], 5)).toBe(50);
    expect(multiples([15, 61], 20)).toEqual([20, 40, 60]);
  });
  test('labels are moved apart and keep their order', () => {
    expect(spread([50, 48, 100], 10)).toEqual([58, 48, 100]);
  });
});

describe('the plot', () => {
  test('with no reading there is nothing to draw', () => {
    expect(toPlotView({ curves: [curve(1, [])], probes: [], now })).toBeNull();
  });

  test('a hotter reading is higher up, and everything stays inside', () => {
    const [line] = draw([curve(1, [10, 30, 70])]).lines;
    const heights = line?.points.split(' ').map((point) => Number(point.split(',')[1])) ?? [];
    expect(heights).toEqual([...heights].sort((a, b) => b - a));
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(PLOT.top);
    expect(line?.end.x).toBeLessThanOrEqual(PLOT.right);
  });

  test('a forecast ends at the target when it fits', () => {
    const view = draw([curve(1, [20, 30, 40])], [probe(1, at(40))]);
    expect(view.lines[0]?.forecast?.to.y).toBe(view.targets[0]?.y);
  });

  test('a forecast hours away is cut off at the edge, short of the target', () => {
    const view = draw([curve(1, [20, 30, 40])], [probe(1, at(900))]);
    expect(view.lines[0]?.forecast?.to.x).toBe(PLOT.right);
    expect(view.lines[0]?.forecast?.to.y).toBeGreaterThan(view.targets[0]?.y ?? 0);
  });

  test.each([
    ['an old reading', probe(1, at(40), { stale: true }), 40],
    ['the target reached', probe(1, at(40)), 60],
    ['no forecast', probe(1, at(40), { forecast: null }), 40],
  ])('there is no dashed line with %s', (_name, state, latest) => {
    expect(draw([curve(1, [20, 30, latest])], [state]).lines[0]?.forecast).toBeNull();
  });

  test('two probes with one target have readable labels, and keep their own numbers', () => {
    const { targets, lines } = draw([curve(2, [10, 20]), curve(4, [10, 20])]);
    expect(targets.map(({ text }) => text)).toEqual(['60°C · P2', '60°C · P4']);
    expect(Math.abs((targets[0]?.labelY ?? 0) - (targets[1]?.labelY ?? 0))).toBeGreaterThan(10);
    expect(lines.map(({ number }) => number)).toEqual([2, 4]);
  });

  test('something below freezing is still on the plot', () => {
    const view = draw([curve(1, [-18, 4])]);
    expect(view.lines[0]?.points).toBeDefined();
    expect(view.heats.some(({ text }) => text.startsWith('-'))).toBe(true);
  });

  test('it can be read out', () => {
    expect(draw([curve(1, [20, 30, 40])], [probe(1, at(40))]).summary).toMatch(
      /Joint 1, probe 1: 40°C at .*, target 60°C, expected at/,
    );
  });
});
