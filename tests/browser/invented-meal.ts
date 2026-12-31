/** A larger cook in progress: many steps, two joints with their curves, ovens and a change. */
import type { CookState, CookStep, ProbeCurve, ProbeState } from '@cooking-assistant/core';
import { inventCook } from './invented-cook.ts';

const MINUTE = 60_000;
const START = Date.parse('2027-01-03T13:00:00Z');
const NOW = 97;
const at = (minute: number) => new Date(START + minute * MINUTE).toISOString();

type Shape = [id: string, from: number, to: number, over?: Partial<CookStep>];
const FINISHED = 6;
const FAN = { mode: 'fan', temperature: 130 };
const watching = (...numbers: number[]) => ({
  probes: numbers.map((number) => ({
    number,
    label: `Example joint ${number}`,
    target: number === 4 ? 48 : 62,
  })),
});

const SHAPES: Shape[] = [
  ['Rest the example batter', 0, 5],
  ['Prepare the example joints', 2, 8],
  ['Heat the small oven', 0, 10, { kind: 'fixed' }],
  ['Sear the example joints', 10, 20],
  ['Peel the example potatoes', 20, 35],
  ['Boil the example potatoes', 35, 47, { kind: 'fixed', equipment: 'hob' }],
  [
    'Roast the example joint until rare',
    12,
    109,
    {
      kind: 'probe',
      endText: 'Take the rare joint out of the small oven',
      equipment: 'small-oven',
      setting: FAN,
      method: [
        'Take the joint out.',
        'Rest it with probe 4 left in.',
        'Cover it loosely with foil.',
      ],
      ...watching(4),
    },
  ],
  [
    'Roast the other example joint',
    12,
    119,
    {
      kind: 'probe',
      endText: 'Take the other joint out of the small oven',
      equipment: 'small-oven',
      setting: FAN,
      ...watching(3),
    },
  ],
  [
    'Put the example parsnips in the oven',
    92,
    96,
    { equipment: 'main-oven', setting: { mode: 'fan', temperature: 200 }, changed: true },
  ],
  [
    'Steam the example carrots',
    97,
    107,
    {
      kind: 'fixed',
      endText: 'Take the crunchy carrots out',
      changedBy: 'assistant',
      changeId: 'change-1',
      method: ['Wait for steady steam.', 'Take the crunchy portion out first.'],
    },
  ],
  [
    'Start the example stuffing',
    117,
    122,
    {
      ingredients: [
        { id: 'crumbs', item: 'example breadcrumbs', quantity: 175, unit: 'g' },
        { id: 'onion', item: 'onions, finely chopped', quantity: 1.5 },
      ],
    },
  ],
  ['Boil the example mash', 132, 150, { kind: 'fixed', equipment: 'hob' }],
  ['Carve and bring everything to the table', 160, 167],
];

const step = ([text, from, to, over = {}]: Shape, index: number): CookStep => ({
  id: `example-meal/${index}`,
  recipeId: 'example-roast',
  text,
  start: at(from),
  end: at(to),
  kind: 'action',
  changed: false,
  estimated: over.kind === 'probe',
  status: 'not-started',
  ...(index < FINISHED && {
    status: 'done' as const,
    marked: { mark: 'done' as const, at: at(to), by: 'shared' },
  }),
  ...over,
});

const readings = (top: number) =>
  Array.from({ length: NOW - 12 }, (_, index) => ({
    at: at(12 + index),
    value: Math.round((8 + (top - 8) * ((index + 1) / (NOW - 12)) ** 1.6) * 10) / 10,
  }));

export const inventCurves = (): ProbeCurve[] => [
  { number: 3, label: 'Example joint 3', target: 62, readings: readings(49.9) },
  { number: 4, label: 'Example joint 4', target: 48, readings: readings(42.1) },
];

const probe = (number: number, value: number, target: number, eta: number): ProbeState => ({
  number,
  label: `Example joint ${number}`,
  value,
  at: at(NOW),
  target,
  forecast: { eta: at(eta), ratePerMinute: 0.5, confidence: 'high' },
  stepId: `example-meal/${number}`,
  behindMinutes: 0,
  holdSafety: null,
  stale: false,
});

export const inventMeal = (): CookState => ({
  ...inventCook(),
  now: at(NOW),
  courses: [{ name: 'Main', serveAt: at(167) }],
  steps: SHAPES.map(step),
  probes: [probe(3, 49.9, 62, 119), probe(4, 42.1, 48, 109)],
  ovens: [
    { id: 'small-oven', reported: { ...FAN, on: true, at: at(NOW) }, expected: FAN, matches: true },
    {
      id: 'main-oven',
      reported: { mode: 'fan', temperature: 180, on: true, at: at(NOW) },
      expected: { mode: 'fan', temperature: 200 },
      matches: false,
    },
  ],
  changes: [
    { id: 'change-1', stepId: 'example-meal/9', text: 'Steam the example carrots', at: at(NOW) },
  ],
});

const LARGE = { steps: 40, probes: [1, 2, 3, 4], minutes: 180 };

/** The largest cook the screens must stay quick with (docs/test-plan.md, N8). */
export function inventLargeMeal(): { cook: CookState; curves: ProbeCurve[] } {
  const steps = Array.from({ length: LARGE.steps }, (_, index) =>
    step([`Large example step ${index}`, NOW + index, NOW + index + 5], FINISHED + index),
  );
  const curves = LARGE.probes.map((number) => ({
    number,
    label: `Example joint ${number}`,
    target: 60,
    readings: Array.from({ length: LARGE.minutes * 6 }, (_, index) => ({
      at: at(NOW - LARGE.minutes + index / 6),
      value: 8 + index / 30 + number,
    })),
  }));
  const probes = LARGE.probes.map((number) => probe(number, 44 + number, 60, NOW + 30));
  return { cook: { ...inventMeal(), steps, probes }, curves };
}
