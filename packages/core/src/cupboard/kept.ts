/**
 * The cupboard as the household keeps it: the list it started from, with what has been changed since.
 * The list is public and the changes are private, so the two are only ever put together in the Worker.
 */
import { omit } from '../lookup.ts';
import type { Cupboard, CupboardItem } from '../types.ts';

/** Why something is not there. `removed`: it should not have been on the list. */
export type CupboardExit = 'used-up' | 'removed';

/** What was said about one thing since the list was made. */
export interface CupboardChange {
  id: string;
  revision: number;
  /** Null while it is as the list has it. */
  item: CupboardItem | null;
  gone: CupboardExit | null;
}

export interface StoredCupboardItem extends CupboardItem {
  id: string;
  /** 0 until it is first changed. */
  revision: number;
}

/** Something seen whose label could not be read. */
export interface CupboardGap {
  id: string;
  text: string;
}

/** What the Worker answers with. */
export interface KeptCupboard {
  /** The day somebody looked through all of it. Null when nobody has. */
  checkedOn: string | null;
  things: StoredCupboardItem[];
  /** What ran out, to put back once it is bought. */
  ranOut: StoredCupboardItem[];
  gaps: CupboardGap[];
}

const slug = (words: readonly (string | undefined)[]): string =>
  words
    .map((word = '') => word.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .map((parts) => parts.join('-'))
    .filter(Boolean)
    .join('_');

/**
 * The list gives its things no id, so one is made from what tells two of them apart. Two that are
 * just alike are numbered.
 */
function named<T>(things: readonly T[], toId: (thing: T) => string): [string, T][] {
  const seen = new Map<string, number>();
  return things.map((thing) => {
    const id = toId(thing);
    const before = seen.get(id) ?? 0;
    seen.set(id, before + 1);
    return [before === 0 ? id : `${id}_${before + 1}`, thing];
  });
}

const listedItems = (list: Cupboard | null) =>
  named(list?.items ?? [], ({ name, brand, pack }) => `listed-${slug([name, brand, pack])}`);
const listedGaps = (list: Cupboard | null) =>
  named(list?.gaps ?? [], (text) => `gap-${slug([text])}`);

/** Whether the list it started from has a thing with this id, or something nobody could read. */
export const listedAs = (list: Cupboard | null, id: string): 'item' | 'gap' | null => {
  const isIt = ([one]: [string, unknown]) => one === id;
  if (listedItems(list).some(isIt)) return 'item';
  return listedGaps(list).some(isIt) ? 'gap' : null;
};

/** What somebody changed stays as they left it, even when the list no longer has it. */
export function keptCupboard(
  list: Cupboard | null,
  changes: readonly CupboardChange[],
): KeptCupboard {
  const changed = new Map(changes.map((change) => [change.id, change]));
  const listed = listedItems(list);
  const ids = new Set(listed.map(([id]) => id));
  const all = [
    ...listed.map(([id, item]) => {
      const change = changed.get(id);
      return {
        id,
        item: change?.item ?? item,
        revision: change?.revision ?? 0,
        gone: change?.gone,
      };
    }),
    ...changes.filter(({ id }) => !ids.has(id)),
  ].flatMap(({ id, item, revision, gone }) =>
    item ? [{ gone: gone ?? null, thing: { ...item, id, revision } }] : [],
  );
  const which = (wanted: CupboardExit | null) =>
    all.filter(({ gone }) => gone === wanted).map(({ thing }) => thing);
  return {
    checkedOn: list?.checkedOn ?? null,
    things: which(null),
    ranOut: which('used-up'),
    gaps: listedGaps(list)
      .filter(([id]) => !changed.get(id)?.gone)
      .map(([id, text]) => ({ id, text })),
  };
}

/**
 * What is there now, in the shape of the list, for whatever reads one. Null when there has never
 * been a list and nothing has been added, which is not the same as an empty cupboard.
 */
export function cupboardNow(
  list: Cupboard | null,
  changes: readonly CupboardChange[],
): Cupboard | null {
  const { things, gaps } = keptCupboard(list, changes);
  const [firstSeen] = things.flatMap(({ seenOn }) => seenOn ?? []).sort();
  const checkedOn = list?.checkedOn ?? firstSeen;
  if (checkedOn === undefined) return null;
  return {
    v: 1,
    checkedOn,
    items: things.map((thing) => omit(thing, ['id', 'revision'])),
    gaps: gaps.map(({ text }) => text),
  };
}
