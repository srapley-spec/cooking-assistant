import {
  omit,
  type FreezerExit,
  type FrozenAmount,
  type FrozenThing,
  type StoredFrozenThing,
} from '@cooking-assistant/core';
import { useCallback, useState } from 'preact/hooks';
import { changeFrozen, getFreezer, setGone } from '../api/freezer.ts';
import { useDetailFits } from '../components/use-detail-fits.ts';
import { dateOf } from '../format/time.ts';
import { both, useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import { amountText } from './amounts.ts';
import { applyWords, type ThingWords } from './edit-thing.ts';
import { toFreezerView, type FreezerView, type Order } from './freezer-view.ts';

/** What was just done, and how to take it back. */
export interface Undo {
  text: string;
  back: () => void;
}

export interface FreezerPage {
  view: Loaded<FreezerView>;
  today: string;
  order: Order;
  setOrder: (order: Order) => void;
  text: string;
  setText: (text: string) => void;
  /** On a phone, the same one again closes it. */
  open: (id: string) => void;
  fits: boolean;
  saving: boolean;
  problem: string | null;
  undo: Undo | null;
  left: (thing: StoredFrozenThing, amount: FrozenAmount) => void;
  move: (thing: StoredFrozenThing, place: string) => Promise<boolean>;
  edit: (thing: StoredFrozenThing, typed: ThingWords) => Promise<boolean>;
  gone: (thing: StoredFrozenThing, how: Exclude<FreezerExit, 'mistake'>) => void;
}

const GONE = { used: 'used up', 'thrown-away': 'thrown away' } as const;

const plain = (thing: StoredFrozenThing): FrozenThing => omit(thing, ['id', 'revision']);

export function useFreezerPage(asked: string | undefined): FreezerPage {
  const { api, loadCatalogue } = useServices();
  const load = useCallback(() => getFreezer(api), [api]);
  const list = useLoaded(load, { keep: true });
  const catalogue = useLoaded(loadCatalogue);
  const fits = useDetailFits();
  const [order, setOrder] = useState<Order>('use-first');
  const [text, setText] = useState('');
  const [openId, setOpenId] = useState(asked);
  const [undo, setUndo] = useState<Undo | null>(null);
  const { reload } = list;
  const onConflict = useCallback(() => {
    // Whatever could be undone is not there to go back to.
    setUndo(null);
    reload();
  }, [reload]);
  const { saving, problem, run } = useSaving(onConflict);
  const today = dateOf(Date.now());

  const save = (was: StoredFrozenThing, thing: FrozenThing, said: Undo['text'] | null) =>
    run(async () => {
      const now = await changeFrozen(api, { id: was.id, revision: was.revision, thing });
      list.change((things) => things.map((one) => (one.id === now.id ? now : one)));
      setUndo(said === null ? null : { text: said, back: () => void save(now, plain(was), null) });
    });

  const putBack = (thing: StoredFrozenThing) =>
    run(async () => {
      await setGone(api, thing.id, null);
      list.change((things) => [...things, thing]);
      setOpenId(thing.id);
      setUndo(null);
    });

  const gone: FreezerPage['gone'] = (thing, how) =>
    void run(async () => {
      await setGone(api, thing.id, how);
      list.change((things) => things.filter(({ id }) => id !== thing.id));
      setUndo({
        text: `${thing.name} ${GONE[how]} and taken off the list.`,
        back: () => void putBack(thing),
      });
    });

  const loaded = both(list.state, catalogue.state);
  const looking = { today, order, text, openId, alwaysOpen: fits };
  return {
    view:
      loaded.kind === 'ready'
        ? { kind: 'ready', value: toFreezerView(loaded.value[0], loaded.value[1], looking) }
        : loaded,
    today,
    ...{ order, setOrder, text, setText, fits, saving, undo, gone },
    problem: problem ?? list.problem,
    open: (id) => setOpenId(id === openId && !fits ? undefined : id),
    left: (thing, amount) => {
      const said = `${thing.name}: ${amountText(thing.amount)} changed to ${amountText(amount)}.`;
      void save(thing, { ...plain(thing), amount }, said);
    },
    move: (thing, place) =>
      save(thing, { ...plain(thing), place }, `${thing.name} moved to ${place}.`),
    edit: (thing, typed) =>
      save(thing, plain(applyWords(thing, typed)), `${typed.name.trim()} changed.`),
  };
}
