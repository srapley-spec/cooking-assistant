/** Everything that can be done to the cupboard, each with a way to take the last one back. */
import type {
  CupboardExit,
  CupboardItem,
  KeptCupboard,
  StoredCupboardItem,
} from '@cooking-assistant/core';
import { useCallback, useState } from 'preact/hooks';
import { addToCupboard, changeInCupboard, setCupboardGone } from '../api/cupboard.ts';
import type { Loading } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import {
  boughtItem,
  changedItem,
  isSame,
  plainItem,
  settledItem,
  toItem,
  withCount,
  type ItemWords,
} from './edit-item.ts';

/** What was just done, and how to take it back. */
interface Undo {
  text: string;
  back: () => void;
}

export interface CupboardChanges {
  saving: boolean;
  problem: string | null;
  undo: Undo | null;
  /** Answers whether it was saved. The same id again is the same thing, as it is typed now. */
  add: (id: string, typed: ItemWords) => Promise<boolean>;
  edit: (thing: StoredCupboardItem, typed: ItemWords) => Promise<boolean>;
  settle: (thing: StoredCupboardItem) => void;
  setCount: (thing: StoredCupboardItem, count: number) => void;
  ranOut: (thing: StoredCupboardItem) => void;
  takeOff: (id: string, name: string) => void;
  bought: (thing: StoredCupboardItem) => void;
}

/** The same thing in a newer answer, with the revision to change it from. */
const asSaved = ({ things }: KeptCupboard, was: StoredCupboardItem) =>
  things.find(({ id }) => id === was.id) ?? was;

/** Saves one change at a time, and keeps the way back from the last. */
function useUndoable({ set, reload }: Loading<KeptCupboard>) {
  const [undo, setUndo] = useState<Undo | null>(null);
  const onConflict = useCallback(() => {
    // Whatever could be undone is not there to go back to.
    setUndo(null);
    reload();
  }, [reload]);
  const { saving, problem, run } = useSaving(onConflict);

  const save = (
    text: string,
    work: () => Promise<KeptCupboard>,
    back: (now: KeptCupboard) => Promise<KeptCupboard>,
  ) =>
    run(async () => {
      const now = await work();
      set(now);
      const takeBack = () =>
        void run(async () => {
          set(await back(now));
          setUndo(null);
        });
      setUndo({ text, back: takeBack });
    });
  return { saving, problem, undo, save };
}

export function useCupboardChanges(list: Loading<KeptCupboard>, today: string): CupboardChanges {
  const { api } = useServices();
  const { save, ...state } = useUndoable(list);

  const change = (was: StoredCupboardItem, item: CupboardItem, said: string) =>
    save(
      said,
      () => changeInCupboard(api, was, item),
      (now) => changeInCupboard(api, asSaved(now, was), plainItem(was)),
    );
  const leave = (id: string, how: CupboardExit, said: string) =>
    void save(
      said,
      () => setCupboardGone(api, id, how),
      () => setCupboardGone(api, id, null),
    );

  return {
    ...state,
    add(id, typed) {
      const item = toItem(typed, today);
      return save(
        `${item.name} added.`,
        async () => {
          const now = await addToCupboard(api, id, item);
          const there = now.things.find((one) => one.id === id);
          // Saved before, by a press whose answer was lost, and typed differently since.
          return there && !isSame(there, item) ? changeInCupboard(api, there, item) : now;
        },
        () => setCupboardGone(api, id, 'removed'),
      );
    },
    edit: (thing, typed) =>
      change(thing, changedItem(plainItem(thing), typed, today), `${typed.name.trim()} changed.`),
    settle: (thing) =>
      void change(
        thing,
        settledItem(plainItem(thing), today),
        `${thing.name} is not marked “Not sure” any more.`,
      ),
    setCount: (thing, count) =>
      void change(
        thing,
        withCount(plainItem(thing), count, today),
        `${thing.name}: ${count} there now.`,
      ),
    ranOut: ({ id, name }) => leave(id, 'used-up', `Ran out: ${name}.`),
    takeOff: (id, name) => leave(id, 'removed', `Taken off the list: ${name}`),
    bought: (was) =>
      void save(
        `${was.name} is back in the cupboard.`,
        () => changeInCupboard(api, was, boughtItem(plainItem(was), today)),
        async (now) => {
          await changeInCupboard(api, asSaved(now, was), plainItem(was));
          return setCupboardGone(api, was.id, 'used-up');
        },
      ),
  };
}
