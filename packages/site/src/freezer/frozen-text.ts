/** When something was frozen and how good it still is, in words. Never whether it is safe to eat. */
import {
  FREEZER_KINDS,
  type FrozenThing,
  type Keeping,
  type KeepingState,
} from '@cooking-assistant/core';
import type { Flag } from '../components/status-flag.tsx';

const YEAR = 4;
const MONTH = 7;

const format = (day: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('en-GB', options).format(new Date(`${day}T12:00`));

/** The year is said only when it is another one. */
const yearIfOther = (day: string, today: string): Intl.DateTimeFormatOptions =>
  day.slice(0, YEAR) === today.slice(0, YEAR) ? {} : { year: 'numeric' };

export const dayText = (day: string, today: string): string =>
  format(day, { day: 'numeric', month: 'long', ...yearIfOther(day, today) });

export const monthText = (day: string, today: string): string =>
  format(day, { month: 'long', ...yearIfOther(day, today) });

type Dated = Pick<FrozenThing, 'frozen' | 'bestBefore'>;

const isExact = ({ frozen, bestBefore }: Dated): boolean =>
  bestBefore !== null || (frozen !== null && frozen.from === frozen.to);

/** "Frozen 2 August", "Frozen in October", "Frozen before June", "Date not known". */
export function whenText({ frozen, bestBefore }: Dated, today: string): string {
  if (bestBefore) return `Best before ${dayText(bestBefore, today)}`;
  if (!frozen) return 'Date not known';
  const { from, to } = frozen;
  if (from === null) return `Frozen before ${monthText(to, today)}`;
  if (from === to) return `Frozen ${dayText(to, today)}`;
  if (from.slice(0, MONTH) === to.slice(0, MONTH)) return `Frozen in ${monthText(to, today)}`;
  return `Frozen between ${monthText(from, today)} and ${monthText(to, today)}`;
}

export const GROUPS: { state: KeepingState; title: string; hint: string }[] = [
  { state: 'past-best', title: 'Past its best, still safe', hint: 'Oldest first' },
  { state: 'soon', title: 'Best in the next month', hint: 'Soonest first' },
  { state: 'later', title: 'Best later', hint: '' },
  { state: 'not-known', title: 'Date or kind not known', hint: 'Could be old' },
];

/** Nothing is said about whether something nobody can name is safe. */
const orStillSafe = (text: string, { unsure }: FrozenThing) =>
  unsure ? text : `${text}, still safe`;

/** A best by, once there is one to give that has not gone. */
function bestText(
  thing: FrozenThing,
  { state, bestBy }: Keeping,
  today: string,
): string | undefined {
  if (state === 'not-known') return undefined;
  if (state === 'past-best') return orStillSafe('Past its best', thing);
  if (bestBy === null || bestBy < today) return orStillSafe('May be past its best', thing);
  return `Best by ${isExact(thing) ? dayText(bestBy, today) : monthText(bestBy, today)}`;
}

export function keepingFlags(thing: FrozenThing, keeping: Keeping, today: string): Flag[] {
  const best = bestText(thing, keeping, today);
  return [
    ...(best === undefined ? [] : [{ tone: 'neutral' as const, text: best }]),
    ...(thing.unsure ? [{ tone: 'unconfirmed' as const, text: 'Not sure what it is' }] : []),
  ];
}

const SAFE = 'Kept frozen, it is still safe to eat.';
const TIRED = 'It may have lost some taste or texture, so use it soon.';
const NO_DATE =
  'Nobody recorded when this was frozen, so the app cannot say how good it still is. If you remember roughly when it went in, add that with Change.';
const NO_KIND =
  'The app does not know what kind of food this is, so it cannot say how long it stays good. Add that with Change.';

const ruleText = ({ kind, bestBefore }: FrozenThing): string => {
  if (bestBefore) return 'The date is the one on the packet.';
  const known = kind === null ? undefined : FREEZER_KINDS[kind];
  return known
    ? `${known.label}: at its best for about ${known.months} months after freezing.`
    : '';
};

/** Why it is where it is in the list. */
export function whyText(thing: FrozenThing, { state, bestBy }: Keeping, today: string): string {
  const safe = thing.unsure ? '' : SAFE;
  if (state === 'not-known') {
    return thing.frozen ? NO_KIND : [NO_DATE, safe].filter(Boolean).join(' ');
  }
  // A rough date can have gone on its earliest day and not on its latest.
  const mayBePast = bestBy === null || bestBy < today;
  const past = mayBePast ? [safe, TIRED] : [];
  return [`${whenText(thing, today)}.`, ruleText(thing), ...past].filter(Boolean).join(' ');
}
