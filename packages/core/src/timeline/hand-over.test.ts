import { expect, test } from 'vitest';
import { plan } from '../../../../tests/fixtures/index.ts';
import { timelineOf } from '../../../../tests/fixtures/invent.ts';
import { startsAlone } from './hand-over.ts';
import { shift } from './shift.ts';

const { steps } = timelineOf(plan);
const alone = (rows: typeof steps) =>
  rows.filter((step) => startsAlone(step, rows)).map(({ id }) => id);

test('a timer after an action, or after nothing, starts alone; one a timer hands over to does not', () => {
  expect(alone(steps)).toEqual([
    'example-roast/heat',
    'example-soup/simmer',
    'example-steamed-veg/example-steamed-carrots/steam-soft',
    'example-steamed-veg/example-steamed-carrots/steam',
    'example-batch-puddings/reheat',
  ]);
});

test('a timer moved away from the one before it starts alone', () => {
  const later = shift(steps, 10, { fromStepId: 'example-roast/crisp' });
  expect(alone(later)).toContain('example-roast/crisp');
});
