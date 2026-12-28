import { MINUTE, minutesToMs, msToMinutes, offsetOf, toIso, toMs } from '../time.ts';
import type { TimelineStep } from '../timeline/types.ts';

export interface Reading {
  at: string;
  /** Degrees C. */
  value: number;
}

export interface Forecast {
  /** When it reaches its target. */
  eta: string;
  /** Degrees C a minute, now. */
  ratePerMinute: number;
  /** `high` near the target, where it has been out by minutes and not tens of minutes. */
  confidence: 'low' | 'high';
}

/**
 * Chosen by replaying the recorded curves in `tests/contracts/core/probe-curves.json`; the
 * comparison is in `docs/forecast.md`. Shares are of the climb from the first reading to target.
 */
export const FORECAST = {
  /** Only this many of the latest minutes say how fast it is climbing. */
  windowMinutes: 30,
  /**
   * Degrees a minute. Slower than this is a stall or a flicker of the probe, and carrying it on
   * would give a finish hours or weeks away. The recorded cooks climbed several times faster.
   */
  slowestRate: 0.05,
  /** If it has not climbed over this many of the latest minutes, it is not climbing now. */
  nowMinutes: 10,
  /** Before this much of the climb, a cold centre has barely begun and any forecast is wrong. */
  earliestShare: 0.4,
  highConfidenceShare: 0.8,
} as const;

interface Point {
  minute: number;
  value: number;
}

function pointsOf(readings: readonly Reading[]): Point[] {
  const byTime = new Map(
    readings
      .map(({ at, value }) => ({ minute: toMs(at) / MINUTE, value }))
      .filter(({ minute, value }) => Number.isFinite(minute) && Number.isFinite(value))
      .map((point) => [point.minute, point]),
  );
  return [...byTime.values()].sort((a, b) => a.minute - b.minute);
}

const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** The slope of the best straight line through the points, in degrees a minute. */
function slopeOf(points: readonly Point[]): number {
  const middle = mean(points.map(({ minute }) => minute));
  const level = mean(points.map(({ value }) => value));
  const rise = points.map(({ minute, value }) => (minute - middle) * (value - level));
  const run = points.map(({ minute }) => (minute - middle) ** 2);
  return points.length < 2 ? 0 : mean(rise) / mean(run);
}

/** The readings in the window, or the last two when they are further apart than that. */
function latest(points: readonly Point[], minutes: number): readonly Point[] {
  const now = points.at(-1)?.minute ?? 0;
  const inside = points.filter(({ minute }) => minute >= now - minutes);
  return inside.length >= 2 ? inside : points.slice(-2);
}

/**
 * When a probe will reach its target, going on climbing as it has lately. `null` when there is
 * nothing honest to say: too few readings, too early in the climb, or not climbing. Readings may
 * come in any order and more than once.
 */
export function forecast(readings: readonly Reading[], target: number): Forecast | null {
  const points = pointsOf(readings);
  const [first] = points;
  const last = points.at(-1);
  if (!first || !last) return null;
  const offset = offsetOf(readings[0]?.at ?? '');
  const left = target - last.value;
  const ratePerMinute = slopeOf(latest(points, FORECAST.windowMinutes));
  const rateNow = slopeOf(latest(points, FORECAST.nowMinutes));
  const isClimbing = Math.min(ratePerMinute, rateNow) >= FORECAST.slowestRate;
  const etaIn = (minutes: number) => toIso(last.minute * MINUTE + minutesToMs(minutes), offset);
  if (left <= 0) return { eta: etaIn(0), ratePerMinute, confidence: 'high' };

  const share = (last.value - first.value) / (target - first.value);
  if (!isClimbing || share < FORECAST.earliestShare) return null;
  const confidence = share >= FORECAST.highConfidenceShare ? 'high' : 'low';
  return { eta: etaIn(left / ratePerMinute), ratePerMinute, confidence };
}

/** Minutes a step is running behind its plan. Negative means ahead. */
export const scheduleDrift = (
  { eta }: Pick<Forecast, 'eta'>,
  { end }: Pick<TimelineStep, 'end'>,
): number => msToMinutes(toMs(eta) - toMs(end));
