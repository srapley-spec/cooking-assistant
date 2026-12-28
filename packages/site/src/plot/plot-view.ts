/** Works out a temperature plot: where every line, mark and label goes. No drawing here. */
import type { ProbeCurve, ProbeState } from '@cooking-assistant/core';
import { formatTemperature } from '../format/measures.ts';
import { formatClock } from '../format/time.ts';
import { chooseStep, linear, multiples, spread, type Scale } from './scale.ts';

type ProbeReading = ProbeCurve['readings'][number];

const MINUTE = 60_000;

/** The drawing's own units. It is stretched to the width it is given. */
export const PLOT = { width: 358, height: 226, left: 34, right: 330, top: 10, bottom: 200 };
const TIME_STEPS = [5, 10, 15, 30, 60, 120, 240].map((minutes) => minutes * MINUTE);
const HEAT_STEPS = [10, 20, 50, 100];
const MOST_TIMES = 4;
const MOST_HEATS = 5;
const SHORTEST = 30 * MINUTE;
/** A forecast hours away would squash everything read so far, so it runs off the edge instead. */
const LONGEST_AHEAD = 60 * MINUTE;
const HEADROOM = 5;
const LABEL_GAP = 13;

interface Point {
  x: number;
  y: number;
}
interface Mark {
  at: number;
  text: string;
}

export interface PlotLine {
  /** The probe's number, which also gives the line its colour, whatever else is drawn. */
  number: number;
  name: string;
  points: string;
  end: Point;
  /** The number beside the end of the line. */
  labelY: number;
  forecast: { from: Point; to: Point } | null;
  previous: string | null;
}

export interface PlotTarget {
  number: number;
  y: number;
  labelY: number;
  text: string;
}

export interface PlotView {
  lines: PlotLine[];
  targets: PlotTarget[];
  times: Mark[];
  heats: Mark[];
  nowX: number;
  /** The whole plot in a sentence, for anyone who cannot see it. */
  summary: string;
}

export interface PlotInput {
  curves: ProbeCurve[];
  probes: ProbeState[];
  now: number;
  /** Last time's curves by probe number, already moved to start when these did. */
  previous?: Record<number, ProbeReading[]>;
}

interface Scales {
  x: Scale;
  y: Scale;
  time: [number, number];
  heat: [number, number];
}

const ms = (at: string): number => Date.parse(at);

function timeRange({ curves, probes, now }: PlotInput): [number, number] {
  const starts = curves.flatMap(({ readings }) => readings.slice(0, 1).map(({ at }) => ms(at)));
  const start = Math.min(now, ...starts);
  const etas = probes.flatMap(({ forecast }) => (forecast ? [ms(forecast.eta)] : []));
  const end = Math.max(now, ...etas.map((eta) => Math.min(eta, now + LONGEST_AHEAD)));
  return [start, Math.max(end, start + SHORTEST)];
}

function heatRange({ curves }: PlotInput): [number, number] {
  const values = curves.flatMap(({ target, readings }) => [
    target,
    ...readings.map(({ value }) => value),
  ]);
  const [step = 1] = HEAT_STEPS;
  const lowest = Math.floor(Math.min(0, ...values) / step) * step;
  return [lowest, Math.ceil((Math.max(...values) + HEADROOM) / step) * step];
}

function scalesFor(input: PlotInput): Scales {
  const time = timeRange(input);
  const heat = heatRange(input);
  return {
    time,
    heat,
    x: linear(time, [PLOT.left, PLOT.right]),
    y: linear(heat, [PLOT.bottom, PLOT.top]),
  };
}

const place = ({ at, value }: ProbeReading, { x, y }: Scales): Point => ({
  x: x(ms(at)),
  y: y(value),
});

const pointsOf = (readings: ProbeReading[], scales: Scales): string =>
  readings
    .map((reading) => place(reading, scales))
    .map(({ x, y }) => `${x},${y}`)
    .join(' ');

/** From the last reading towards the target, cut off where the plot ends. */
function forecastLine(latest: ProbeReading, probe: ProbeState | undefined, scales: Scales) {
  if (!probe?.forecast || probe.stale || latest.value >= probe.target) return null;
  const from = ms(latest.at);
  const eta = Math.max(ms(probe.forecast.eta), from + MINUTE);
  const until = Math.min(eta, scales.time[1]);
  const value = latest.value + ((probe.target - latest.value) * (until - from)) / (eta - from);
  return { from: place(latest, scales), to: { x: scales.x(until), y: scales.y(value) } };
}

function linesFor({ curves, probes, previous = {} }: PlotInput, scales: Scales): PlotLine[] {
  const drawn = curves.flatMap((curve) => {
    const latest = curve.readings.at(-1);
    return latest ? [{ curve, latest, end: place(latest, scales) }] : [];
  });
  const labels = spread(
    drawn.map(({ end }) => end.y),
    LABEL_GAP,
  );
  return drawn.map(({ curve, latest, end }, index) => {
    const before = previous[curve.number];
    return {
      number: curve.number,
      name: curve.label,
      points: pointsOf(curve.readings, scales),
      end,
      labelY: labels[index] ?? end.y,
      forecast: forecastLine(
        latest,
        probes.find(({ number }) => number === curve.number),
        scales,
      ),
      previous: before ? pointsOf(before, scales) : null,
    };
  });
}

function targetsFor({ curves }: PlotInput, { y }: Scales): PlotTarget[] {
  const labels = spread(
    curves.map(({ target }) => y(target)),
    LABEL_GAP,
  );
  return curves.map(({ number, target }, index) => ({
    number,
    y: y(target),
    labelY: labels[index] ?? y(target),
    text: `${formatTemperature(target)} · P${number}`,
  }));
}

function summarise({ curves, probes }: PlotInput): string {
  const sentences = curves.map(({ number, label, target, readings }) => {
    const latest = readings.at(-1);
    const forecast = probes.find((probe) => probe.number === number)?.forecast;
    const reading = latest
      ? `${formatTemperature(latest.value)} at ${formatClock(latest.at)}`
      : 'no reading yet';
    const outlook = forecast ? `, expected at ${formatClock(forecast.eta)}` : '';
    return `${label}, probe ${number}: ${reading}, target ${formatTemperature(target)}${outlook}.`;
  });
  return `Core temperatures over time. ${sentences.join(' ')}`;
}

/** Null until there is something to draw. */
export function toPlotView(input: PlotInput): PlotView | null {
  if (!input.curves.some(({ readings }) => readings.length > 0)) return null;
  const scales = scalesFor(input);
  const { time, heat, x, y } = scales;
  const timeStep = chooseStep(time[1] - time[0], TIME_STEPS, MOST_TIMES);
  const heatStep = chooseStep(heat[1] - heat[0], HEAT_STEPS, MOST_HEATS);
  return {
    lines: linesFor(input, scales),
    targets: targetsFor(input, scales),
    times: multiples(time, timeStep).map((at) => ({ at: x(at), text: formatClock(at) })),
    heats: multiples(heat, heatStep).map((value) => ({ at: y(value), text: String(value) })),
    nowX: x(input.now),
    summary: summarise(input),
  };
}
