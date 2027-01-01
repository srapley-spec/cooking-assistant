/** The people cooking are booked as equipment is: no more steps done by hand at once than cooks. */
import { expect, test } from 'vitest';
import type { Kitchen } from '../types.ts';
import { Bookings, type Booked } from './bookings.ts';

const kitchen = { equipment: [] } as unknown as Kitchen;
const byHand = (id: string): Booked => ({ id, kind: 'action' });
const timer = (id: string): Booked => ({ id, kind: 'fixed' });

test('with one cook, a second step done by hand goes before the first', () => {
  const bookings = new Bookings(kitchen, 1);
  bookings.place(byHand('carve'), { start: 10, end: 20 });
  expect(bookings.hasRoom(byHand('slice'), { start: 15, end: 25 })).toBe(false);
  expect(bookings.latest(byHand('slice'), 20, 5)).toEqual({ start: 5, end: 10 });
});

test('with two cooks, two steps done by hand go together and a third goes before', () => {
  const bookings = new Bookings(kitchen, 2);
  bookings.place(byHand('carve'), { start: 10, end: 20 });
  expect(bookings.latest(byHand('slice'), 20, 5)).toEqual({ start: 15, end: 20 });
  bookings.place(byHand('slice'), { start: 15, end: 20 });
  expect(bookings.latest(byHand('stir'), 20, 5)).toEqual({ start: 10, end: 15 });
  bookings.place(byHand('stir'), { start: 10, end: 15 });
  expect(bookings.latest(byHand('whisk'), 20, 5)).toEqual({ start: 5, end: 10 });
});

test('a timer takes nobody, and steps end to end do not clash', () => {
  const bookings = new Bookings(kitchen, 1);
  bookings.place(byHand('carve'), { start: 10, end: 20 });
  expect(bookings.hasRoom(timer('rest'), { start: 10, end: 20 })).toBe(true);
  expect(bookings.hasRoom(byHand('serve'), { start: 20, end: 25 })).toBe(true);
  expect(bookings.hasRoom(byHand('peel'), { start: 5, end: 10 })).toBe(true);
});

test('a step being moved with others is not counted against itself or them', () => {
  const bookings = new Bookings(kitchen, 1);
  bookings.place(byHand('carve'), { start: 10, end: 20 });
  expect(bookings.fits(byHand('slice'), { start: 12, end: 18 }, new Set(['carve']))).toBe(true);
});

test('where nobody says how many are cooking, nothing done by hand is held apart', () => {
  const bookings = new Bookings(kitchen);
  bookings.place(byHand('carve'), { start: 10, end: 20 });
  expect(bookings.hasRoom(byHand('slice'), { start: 10, end: 20 })).toBe(true);
});
