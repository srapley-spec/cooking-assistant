import type { CookState } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import agreed from '../../../../tests/contracts/i2/cooks-put-probe.json' with { type: 'json' };
import { formatClock } from '../format/time.ts';
import {
  laterText,
  NO_KIND,
  NOWHERE,
  probePut,
  safetyText,
  swapText,
  toProbePlaces,
  type ProbePlacesView,
} from './probe-places.ts';
import { toProbeTile } from './probe-view.ts';
import { toTimerViews } from './timer-view.ts';

const cook = agreed.responses.ok.body as unknown as CookState;
const ROAST = 'example-roast/roast';
const BIRD = 'example-bird';

function look(state: CookState): ProbePlacesView {
  const view = toProbePlaces(state);
  if (!view) throw new Error('nothing to show');
  return view;
}
const optionFor = (view: ProbePlacesView, words: string) =>
  view.options.find(({ label }) => label.startsWith(words))?.id ?? 'none';

test('every probe says what it is in, or that it is not in use, and what it reads', () => {
  const { rows } = look(cook);
  expect(rows.map(({ number, detail, reading }) => [number, detail, reading])).toEqual([
    [1, 'Example roast, centre', '42.1°'],
    [2, 'Example roast, thigh', '55.0°'],
    [3, 'Not in use', '19.5°'],
    [4, 'Not in use', '–'],
  ]);
});

test('it can go in a part that is known, another part, or a timer’s food, but nothing finished', () => {
  const words = look(cook).options.map(({ label }) => label);
  expect(words).toContain('Example roast, thigh · Roast until the probe reaches target');
  expect(words).toContain('Another part in: Roast until the probe reaches target');
  expect(words).toContain('Something in: Steam the example vegetables');
  expect(words.join()).not.toMatch(/Rest under foil|Chop/);
  const steps = cook.steps.map((step) =>
    step.id === ROAST
      ? { ...step, marked: { mark: 'done' as const, at: cook.now, by: 'shared' } }
      : step,
  );
  expect(
    look({ ...cook, steps })
      .options.map(({ label }) => label)
      .join(),
  ).not.toMatch(/Roast/);
});

test('taking a place that has a probe says what happens to that one', () => {
  const view = look(cook);
  const [first, , third] = view.rows;
  if (!first || !third) throw new Error('no rows');
  const thigh = optionFor(view, 'Example roast, thigh');
  expect(swapText(view, first, thigh)).toBe('Probe 2 is there now. The two will change places.');
  expect(swapText(view, third, thigh)).toContain('no longer be in use');
  expect(swapText(view, first, first.chosen)).toBeNull();
  expect(swapText(view, first, NOWHERE)).toBeNull();
});

test('a new part needs a name of its own and a target its food is safe at', () => {
  const view = look(cook);
  const part = optionFor(view, 'Another part');
  const typed = { label: ' Wing ', target: 65, kind: BIRD };
  expect(probePut(view, part, typed)).toEqual({
    ...{ stepId: ROAST, label: 'Wing', target: 65, food: BIRD },
  });
  expect(probePut(view, part, { ...typed, kind: NO_KIND, target: 40 })).toMatchObject({
    food: null,
  });
  expect(probePut(view, part, { ...typed, target: 57 })).toBeUndefined();
  expect(probePut(view, part, { ...typed, target: null })).toBeUndefined();
  expect(probePut(view, part, { ...typed, label: ' ' })).toBeUndefined();
  expect(probePut(view, part, { ...typed, label: 'Example roast, thigh' })).toBeUndefined();
  expect(probePut(view, optionFor(view, 'Example roast, thigh'), typed)).toEqual({
    ...{ stepId: ROAST, label: 'Example roast, thigh' },
  });
  expect(probePut(view, NOWHERE, typed)).toBeNull();
});

test('a new part starts with the target and the kind of food of its step', () => {
  const steps = cook.steps.map((step) => (step.id === ROAST ? { ...step, foods: [BIRD] } : step));
  const view = look({ ...cook, steps });
  expect(view.places[optionFor(view, 'Another part')]).toMatchObject({ target: 60, food: BIRD });
});

test('food that ought to be measured and is not is named', () => {
  const steps = cook.steps.map((step) =>
    step.id === ROAST ? { ...step, probes: step.probes?.slice(0, 1) ?? [] } : step,
  );
  expect(look({ ...cook, steps }).unmeasured).toEqual(['Example roast, thigh']);
  expect(look(cook).unmeasured).toEqual([]);
});

test('what makes a food safe is said in words', () => {
  expect(safetyText(cook.foodKinds?.[0])).toBe('Safe from 58°C for 2 minutes.');
  expect(safetyText({ id: 'a', label: 'A', sear: true })).toContain('seared');
  expect(safetyText(undefined)).toBeNull();
});

test('a Worker that cannot be told where a probe is offers nothing', () => {
  const older = { ...cook };
  delete older.spareProbes;
  expect(toProbePlaces(older)).toBeNull();
});

test('the row of a step with several probes says which part each is in', () => {
  const roast = toTimerViews(cook).find(({ row }) => row.id === ROAST)?.row;
  expect(roast?.detail).toContain('Example roast, centre: Probe 1 is 42.1°C');
  expect(roast?.detail).toContain('Example roast, thigh: Probe 2 is settling. Target 65°C.');
});

test('a probe that is settling shows what it reads, and that it does not count yet', () => {
  const [, thigh] = cook.probes;
  if (!thigh) throw new Error('no probe');
  expect(toProbeTile(thigh, { steps: cook.steps })).toMatchObject({
    reading: '55.0°',
    meaning: 'Settling, so this does not count yet. Type in the temperature if it is right.',
    stale: true,
  });
  const roast = toTimerViews(cook).find(({ row }) => row.id === ROAST);
  expect(roast?.row.detail).toContain('Example roast, thigh: Probe 2 is settling. Target 65°C.');
});

test('a part a person took the probe out of has to be checked by hand', () => {
  const steps = cook.steps.map((step) =>
    step.id === ROAST
      ? {
          ...step,
          probes: step.probes?.slice(0, 1) ?? [],
          places: step.places?.map((place, index) =>
            index === 1 ? { ...place, emptied: true as const } : place,
          ),
        }
      : step,
  );
  const changed = { ...cook, steps } as CookState;
  expect(look(changed).unmeasured).toEqual(['Example roast, thigh']);
  const roast = toTimerViews(changed).find(({ row }) => row.id === ROAST);
  expect(roast?.row.detail).toContain('Example roast, centre: Probe 1');
  expect(roast?.row.detail).toContain('Example roast, thigh: Target 65°C. Check by hand.');
});

test('choosing the food a probe goes on to later says when, as there is nothing to change yet', () => {
  const steps = cook.steps.map((step) =>
    step.id === 'example-vegetables/steam'
      ? { ...step, probes: [{ number: 1, label: 'Example potato', target: 95 }] }
      : step,
  );
  const view = look({ ...cook, steps });
  const [first, , third] = view.rows;
  if (!first || !third) throw new Error('no rows');
  const potato = optionFor(view, 'Example potato');
  const start = steps.find(({ id }) => id === 'example-vegetables/steam')?.start ?? '';
  expect(laterText(view, first, potato)).toBe(
    `Probe 1 goes on to this at about ${formatClock(start)}. If it is in already, mark “Roast until the probe reaches target” as done.`,
  );
  expect(laterText(view, first, first.chosen)).toBeNull();
  expect(laterText(view, third, potato)).toBeNull();
});
