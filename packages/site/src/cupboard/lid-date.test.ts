import { expect, test } from 'vitest';
import { lidDateText, parseLidDate, pastLidDateText, writeLidDate } from './lid-date.ts';

test.each([
  ['2030', '2030'],
  ['11/2030', '2030-11'],
  ['11/30', '2030-11'],
  ['8 2030', '2030-08'],
  ['4/11/2030', '2030-11-04'],
  [' 04.11.30 ', '2030-11-04'],
  ['29/02/2032', '2032-02-29'],
])('%s on a lid is %s', (typed, date) => {
  expect(parseLidDate(typed)).toBe(date);
});

test.each(['', '30', '13/2030', '31/11/2030', '29/02/2031', '0/2030', 'August 2030', '2030-11-04'])(
  '“%s” is not a date on a lid',
  (typed) => {
    expect(parseLidDate(typed)).toBeNull();
  },
);

test.each(['2030', '2030-11', '2030-11-04'])('%s is typed back as it was', (date) => {
  expect(parseLidDate(writeLidDate(date))).toBe(date);
});

test('a date in words', () => {
  expect(lidDateText('2030-11')).toBe('Date on the lid: Nov 2030');
  expect(pastLidDateText('2030')).toBe('Date on the lid: 2030, now past');
  expect(writeLidDate(undefined)).toBe('');
});
