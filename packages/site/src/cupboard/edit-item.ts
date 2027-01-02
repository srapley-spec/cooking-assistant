/** Something in the cupboard as typed in boxes, and back again. */
import { omit, type CupboardItem, type StoredCupboardItem } from '@cooking-assistant/core';
import { otherKind } from '../config/cupboard.json';
import { parseLidDate, writeLidDate } from './lid-date.ts';

export interface ItemWords {
  name: string;
  kind: string;
  /** Empty when nobody counted. */
  count: string;
  brand: string;
  pack: string;
  dateOnLid: string;
  /** With commas between. */
  alsoCalled: string;
  note: string;
}

export const NOTHING_TYPED: ItemWords = {
  ...{ name: '', kind: otherKind, count: '', brand: '', pack: '' },
  ...{ dateOnLid: '', alsoCalled: '', note: '' },
};

/** Without what the Worker adds. */
export const plainItem = (thing: StoredCupboardItem): CupboardItem =>
  omit(thing, ['id', 'revision']);

export const wordsFor = (item: CupboardItem): ItemWords => ({
  ...{ name: item.name, kind: item.kind, count: item.count?.toString() ?? '' },
  ...{ brand: item.brand ?? '', pack: item.pack ?? '', note: item.note ?? '' },
  dateOnLid: writeLidDate(item.dateOnLid),
  alsoCalled: item.alsoCalled?.join(', ') ?? '',
});

/** Whether both say the same, whatever order it is written in. */
export const isSame = (one: CupboardItem, other: CupboardItem): boolean =>
  JSON.stringify(wordsFor(one)) === JSON.stringify(wordsFor(other));

const isCount = (typed: string): boolean => /^[1-9]\d{0,2}$/.test(typed.trim());

/** Why what is typed cannot be saved, or null when it can. */
export function wordsProblem({ name, count, dateOnLid }: ItemWords): string | null {
  if (name.trim() === '') return 'Say what it is.';
  if (count.trim() !== '' && !isCount(count))
    return 'Say how many there are as a whole number, such as 2, or leave it empty.';
  if (dateOnLid.trim() !== '' && parseLidDate(dateOnLid) === null)
    return 'Write the date as 2027, 08/2027 or 15/08/2027, or leave it empty.';
  return null;
}

const split = (typed: string): string[] => [
  ...new Set(
    typed
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean),
  ),
];

/** What is typed, which has no problem, with nothing where a box is empty. */
export function toItem(typed: ItemWords, today: string): CupboardItem {
  const [brand, pack, note] = [typed.brand, typed.pack, typed.note].map((text) => text.trim());
  const dateOnLid = parseLidDate(typed.dateOnLid);
  const alsoCalled = split(typed.alsoCalled);
  return {
    name: typed.name.trim(),
    ...(alsoCalled.length > 0 && { alsoCalled }),
    kind: typed.kind,
    ...(brand && { brand }),
    ...(pack && { pack }),
    ...(isCount(typed.count) && { count: Number(typed.count) }),
    ...(dateOnLid !== null && { dateOnLid }),
    seenOn: today,
    ...(note && { note }),
  };
}

const kept = ({ alsoCalled }: CupboardItem) => (alsoCalled ? { alsoCalled } : {});

/** Saying what it is, or who makes it, settles what nobody was sure of. Nothing else does. */
export function changedItem(was: CupboardItem, typed: ItemWords, today: string): CupboardItem {
  const isUntouched = typed.alsoCalled === wordsFor(was).alsoCalled;
  // A name can have a comma of its own, so names nobody touched are not read back from the box.
  const now = isUntouched
    ? { ...toItem({ ...typed, alsoCalled: '' }, today), ...kept(was) }
    : toItem(typed, today);
  const isSettled = now.name !== was.name || now.brand !== was.brand;
  const { unconfirmed } = was;
  return { ...now, ...(unconfirmed !== undefined && !isSettled && { unconfirmed }) };
}

export const settledItem = (was: CupboardItem, today: string): CupboardItem => ({
  ...omit(was, ['unconfirmed']),
  seenOn: today,
});

export const withCount = (was: CupboardItem, count: number, today: string): CupboardItem => ({
  ...was,
  count,
  seenOn: today,
});

/** A new one of something that ran out: nobody has read its date, and there is one of it. */
export const boughtItem = (was: CupboardItem, today: string): CupboardItem => ({
  ...omit(was, ['dateOnLid']),
  ...(was.count !== undefined && { count: 1 }),
  seenOn: today,
});
