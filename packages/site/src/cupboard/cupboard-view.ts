/** What the Cupboard screen shows. */
import {
  isLidDateOver,
  mentions,
  type CupboardGap,
  type KeptCupboard,
  type StoredCupboardItem,
} from '@cooking-assistant/core';
import type { Option } from '../components/choices.tsx';
import type { Flag } from '../components/status-flag.tsx';
import { foldAbove, kinds, otherKind } from '../config/cupboard.json';
import { formatDayAndMonth } from '../format/time.ts';
import { count } from '../format/words.ts';
import { lidDateText, pastLidDateText } from './lid-date.ts';

export type Show = 'all' | 'unsure' | 'past';

export interface CupboardRowView {
  thing: StoredCupboardItem;
  detail: string;
  /** How many, where somebody counted. */
  end: string;
  flags: Flag[];
  /** How many there are after using one, where that leaves some. */
  oneFewer: number | null;
  /** After buying one, where somebody counted. */
  oneMore: number | null;
}

export interface CupboardView {
  counts: string;
  /** Nothing has ever been listed. */
  isEmpty: boolean;
  /** Offered only where there is something to sort out. */
  shows: Option<Show>[];
  show: Show;
  noMatch: string | null;
  groups: { title: string; rows: CupboardRowView[] }[];
  /** Whether the groups begin closed, because there is too much to look through. */
  isFolded: boolean;
  ranOut: CupboardRowView[];
  gaps: CupboardGap[];
  /** What something can be filed under. */
  kinds: Option[];
}

export interface Looking {
  today: string;
  text: string;
  show: Show;
}

const isPast = ({ dateOnLid }: StoredCupboardItem, today: string) =>
  isLidDateOver(dateOnLid, today);
const isUnsure = ({ unconfirmed }: StoredCupboardItem) => unconfirmed !== undefined;

const byName = (one: StoredCupboardItem, other: StoredCupboardItem) =>
  one.name.localeCompare(other.name);

function toRow(thing: StoredCupboardItem, today: string): CupboardRowView {
  const { brand, pack, note, dateOnLid, unconfirmed, count: number } = thing;
  const isOver = isPast(thing, today);
  const flags: Flag[] = [
    ...(unconfirmed === undefined
      ? []
      : [{ tone: 'unconfirmed' as const, text: `Not sure. ${unconfirmed}` }]),
    ...(dateOnLid !== undefined && isOver
      ? [{ tone: 'planned' as const, text: pastLidDateText(dateOnLid) }]
      : []),
  ];
  return {
    thing,
    detail: [brand, pack, !isOver && dateOnLid && lidDateText(dateOnLid), note]
      .filter(Boolean)
      .join(' · '),
    end: number === undefined ? '' : `× ${number}`,
    flags,
    oneFewer: number !== undefined && number > 1 ? number - 1 : null,
    oneMore: number === undefined ? null : number + 1,
  };
}

/** What to look for in the shop. Its old date and how many there were say nothing now. */
const toRanOutRow = (thing: StoredCupboardItem): CupboardRowView => ({
  thing,
  detail: [thing.brand, thing.pack].filter(Boolean).join(' · '),
  ...{ end: '', flags: [], oneFewer: null, oneMore: null },
});

function toShows(things: readonly StoredCupboardItem[], today: string): Option<Show>[] {
  const unsure = things.filter(isUnsure).length;
  const past = things.filter((thing) => isPast(thing, today)).length;
  const some: Option<Show>[] = [
    ...(unsure > 0 ? [{ id: 'unsure' as const, label: `Not sure · ${unsure}` }] : []),
    ...(past > 0 ? [{ id: 'past' as const, label: `Date now past · ${past}` }] : []),
  ];
  return some.length > 0 ? [{ id: 'all', label: 'Everything' }, ...some] : [];
}

const kindsIn = (things: readonly StoredCupboardItem[]): string[] =>
  [...new Set(things.map(({ kind }) => kind))].sort((one, other) => one.localeCompare(other));

export function toCupboardView(
  { checkedOn, things, ranOut, gaps }: KeptCupboard,
  { today, text: typed, show: asked }: Looking,
): CupboardView {
  const text = typed.trim();
  const shows = toShows(things, today);
  // The last one sorted out leaves nothing to narrow to.
  const show = shows.some(({ id }) => id === asked) ? asked : 'all';
  const isShown = (thing: StoredCupboardItem) =>
    show === 'all' || (show === 'unsure' ? isUnsure(thing) : isPast(thing, today));
  const isFound = ({ name, alsoCalled = [], brand = '' }: StoredCupboardItem) =>
    text === '' || mentions([name, ...alsoCalled, brand], text);
  const shown = things.filter((thing) => isShown(thing) && isFound(thing)).sort(byName);
  const gone = ranOut.filter(isFound);
  const isNothing = shown.length + gone.length === 0 && things.length + ranOut.length > 0;
  const seen = checkedOn && `all of it looked through on ${formatDayAndMonth(checkedOn)}`;
  return {
    counts: [count(things.length, 'thing'), seen].filter(Boolean).join(' · '),
    isEmpty: things.length + ranOut.length + gaps.length === 0,
    ...{ shows, show },
    noMatch: isNothing && text !== '' ? `Nothing here matches “${text}”.` : null,
    groups: kindsIn(shown).map((kind) => ({
      title: kind,
      rows: shown.filter((thing) => thing.kind === kind).map((thing) => toRow(thing, today)),
    })),
    isFolded: shown.length > foldAbove && show === 'all' && text === '',
    ranOut: gone.map(toRanOutRow),
    gaps,
    kinds: [...new Set([...kinds, ...kindsIn([...things, ...ranOut]), otherKind])].map((kind) => ({
      ...{ id: kind, label: kind },
    })),
  };
}
