import type { Measured } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import example from '../../../../tests/contracts/i2/kitchen-measured.json' with { type: 'json' };
import { measuredFor } from './measured-view.ts';

const all = example.responses.ok.body.measured as Measured[];

test('a piece shows what it did, how long it took and what the probes read', () => {
  expect(measuredFor(all, ['main-oven'])).toEqual([
    {
      title: 'Example roast bird, Sun 5 Jan',
      detail:
        '160°C fan · 2.5kg bird · Took 1 hr 20 min, planned 1 hr 55 min · thickest part of the thigh: 5°C to 75.5°C',
    },
  ]);
});

test('another piece shows nothing, unless it stands in for that one', () => {
  expect(measuredFor(all, ['small-oven'])).toEqual([]);
  expect(measuredFor(all, ['small-oven', 'main-oven'])).toHaveLength(1);
});

test('a time that rests on a tap says so', () => {
  const tapped = all.map((one): Measured => ({ ...one, endedBy: 'person', probes: [] }));
  expect(measuredFor(tapped, ['main-oven'])[0]?.detail).toContain('rough');
});

test('a start that is only the planned one says so', () => {
  const planned = all.map((one): Measured => ({ ...one, startedBy: 'plan' }));
  expect(measuredFor(planned, ['main-oven'])[0]?.detail).toContain('Start taken from the plan');
});
