import type { CookState } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import state from '../../../tests/contracts/i2/states/running.json' with { type: 'json' };
import invented from '../invented.json' with { type: 'json' };
import { readingsFor } from './house.ts';

const cook = state as unknown as CookState;
const roast = cook.steps.find(({ probes }) => probes?.length);
if (!roast?.probes?.[0]) throw new Error('The recorded cook has no step with a probe');
const [{ target }] = roast.probes;
const during = (share: number) => {
  const [from, to] = [Date.parse(roast.start), Date.parse(roast.end)];
  const steps = [{ ...roast, status: 'under-way' as const }];
  return readingsFor({ ...cook, steps }, from + (to - from) * share);
};

test('a probe warms from the room to its target and stays there', () => {
  const values = [0, 0.5, 1, 2].map((share) => during(share)[0]);
  expect(values).toMatchObject([
    { value: invented.roomTemperature },
    { value: (invented.roomTemperature + target) / 2 },
    { value: target },
    { value: target },
  ]);
});

test('nothing is reported for a step that is not under way', () => {
  const steps = cook.steps.map((step) => ({ ...step, status: 'not-started' as const }));
  expect(readingsFor({ ...cook, steps }, Date.now())).toEqual([]);
});
