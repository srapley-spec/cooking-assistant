import { expect, test } from 'vitest';
import { amountText, isCounted, parseAmount, partLeft } from './amounts.ts';

test.each([
  ['500 g', { quantity: 500, unit: 'g' }],
  ['1.5kg', { quantity: 1.5, unit: 'kg' }],
  ['2 tubs', { quantity: 2, unit: 'tubs' }],
  ['1½ loaves', { quantity: 1.5, unit: 'loaves' }],
  ['½ big bag', { quantity: 0.5, unit: 'big bag' }],
  ['big bag', { quantity: 1, unit: 'big bag' }],
  ['6', { quantity: 6 }],
  ['  ', null],
  ['1/2 loaf', { quantity: 0.5, unit: 'loaf' }],
  ['1 1/2 loaves', { quantity: 1.5, unit: 'loaves' }],
  ['half a loaf', { quantity: 0.5, unit: 'loaf' }],
  ['one half loaf', { quantity: 0.5, unit: 'loaf' }],
  ['two and a half loaves', { quantity: 2.5, unit: 'loaves' }],
  ['2 and a half loaves', { quantity: 2.5, unit: 'loaves' }],
  ['One and a half', { quantity: 1.5 }],
  ['two half loaves', { quantity: 2, unit: 'half loaves' }],
  ['a half-eaten pie', { quantity: 1, unit: 'half-eaten pie' }],
  ['two and three quarter loaves', undefined],
  ['Two tubs', { quantity: 2, unit: 'tubs' }],
  ['a big bag', { quantity: 1, unit: 'big bag' }],
  ['tent pack', { quantity: 1, unit: 'tent pack' }],
  ['1000 g', { quantity: 1000, unit: 'g' }],
  ['1,5 kg', { quantity: 1.5, unit: 'kg' }],
  ['1,000 g', undefined],
  ['3-4 fish fingers', undefined],
  ['1/0 loaf', undefined],
  ['-2 bags', undefined],
  ['0 bags', undefined],
])('"%s" is read as %j', (typed, amount) => expect(parseAmount(typed)).toEqual(amount));

test('what is written can be typed back', () => {
  for (const text of ['500g', '½ big bag', '6', '1½ loaves']) {
    expect(amountText(parseAmount(text) ?? null)).toBe(text);
  }
});

test('things are counted, weights and halves are judged by eye', () => {
  expect(isCounted({ quantity: 8, unit: 'thighs' })).toBe(true);
  expect(isCounted({ quantity: 500, unit: 'g' })).toBe(false);
  expect(isCounted({ quantity: 1, unit: 'tub' })).toBe(false);
  expect(isCounted(null)).toBe(false);
});

test('part of something is less than there was, however little that is', () => {
  expect(partLeft({ quantity: 500, unit: 'g' }, 0.75)).toEqual({ quantity: 380, unit: 'g' });
  expect(partLeft({ quantity: 1, unit: 'big bag' }, 0.5)).toEqual({
    quantity: 0.5,
    unit: 'big bag',
  });
  expect(partLeft({ quantity: 0.5, unit: 'tub' }, 0.75)).toEqual({ quantity: 0.25, unit: 'tub' });
  expect(partLeft({ quantity: 0.25, unit: 'tub' }, 0.5)).toEqual({ quantity: 0.25, unit: 'tub' });
  expect(amountText(partLeft(null, 0.5))).toBe('½ left');
});
