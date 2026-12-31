/** A shopping list with everything that can be said about it. Each thing said is saved at once. */
import type { CupboardFind, FrozenOffer, MealsShopping } from '@cooking-assistant/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  clearSpare,
  getShoppingFor,
  markLine,
  recordBought,
  recordSent,
  useCupboardFor,
  useFrozenFor,
  useSpareFor,
  type SentLine,
  type WhichMeals,
} from '../api/shopping.ts';
import { problemText } from '../loading/problem-text.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';
import type { ShoppingRow, ToSend } from './shop-view.ts';
import { useReminders, type Reminders } from './use-reminders.ts';

/** What was put on a list, and has not been noted here as sent. */
interface Unnoted {
  lines: SentLine[];
  /** They did go to Reminders, so sending again would add them twice. */
  added: boolean;
}

export interface Buying {
  state: Loaded<MealsShopping>;
  problem: string | null;
  reminders: Pick<Reminders, 'list' | 'sending' | 'said' | 'asText'>;
  /** Whether a line is ticked, counting a tick that is still being saved. */
  isTicked: (row: ShoppingRow) => boolean;
  tick: (row: ShoppingRow, inHouse: boolean) => void;
  /** For these three: where the offer has something to check, the person has said that they checked it. */
  useSpare: (row: ShoppingRow) => void;
  useFrozen: (row: ShoppingRow, offer: FrozenOffer) => void;
  /** Somebody looked in the cupboard: it is there, or it has to be bought. */
  useCupboard: (row: ShoppingRow, find: CupboardFind) => void;
  notInCupboard: (row: ShoppingRow) => void;
  clearSpare: (line: string) => void;
  /** Says that all of it is in the house. */
  bring: (lines: { plan: string; line: string }[]) => void;
  canSend: boolean;
  send: (what: ToSend) => void;
  /** Says that what could not be sent, or not noted, is on a list. Null when there is nothing. */
  noteSent: (() => void) | null;
}

interface Said {
  problem: string | null;
  /** Something said is not in the list shown yet. */
  saving: boolean;
  /** Ticks being saved, by line. */
  ticks: Record<string, boolean>;
  say: (work: () => Promise<unknown>, done?: () => void) => void;
  tick: (line: string, inHouse: boolean) => void;
}

/** Saves one thing after another, so that ticking and unticking a line ends as it was left. */
function useSaying(refresh: () => Promise<void>): Said {
  const [problem, setProblem] = useState<string | null>(null);
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const queue = useRef(Promise.resolve());
  const waiting = useRef(0);

  const attempt = async (work: () => Promise<unknown>): Promise<void> => {
    try {
      await work();
    } catch (error) {
      setProblem(problemText(error));
    }
  };

  function say(work: () => Promise<unknown>, done?: () => void): void {
    setProblem(null);
    setSaving(true);
    waiting.current += 1;
    queue.current = queue.current.then(async () => {
      await attempt(async () => {
        await work();
        done?.();
      });
      waiting.current -= 1;
      if (waiting.current > 0) return;
      // Nothing more is waiting, so what the Worker has now is how it was left.
      await attempt(refresh);
      // Something ticked meanwhile is not in that answer yet, so it stays as it was ticked.
      if (waiting.current > 0) return;
      setTicks({});
      setSaving(false);
    });
  }

  const tick = (line: string, inHouse: boolean): void =>
    setTicks((before) => ({ ...before, [line]: inHouse }));
  return { problem, saving, ticks, say, tick };
}

interface ListOptions {
  /** Called when what is in the house, or sent, may have changed. */
  onChanged?: () => void;
  /** Counts the changes made to the meals here. Each one asks for the list again. */
  changes?: number;
}

/** The list, asked for again when the app is opened again: somebody else may have been to the shop. */
function useList(which: WhichMeals, { onChanged, changes = 0 }: ListOptions) {
  const { api, platform } = useServices();
  const key = JSON.stringify({ which, changes });
  const load = useCallback(async () => {
    const asked = JSON.parse(key) as { which: WhichMeals };
    return { key, list: await getShoppingFor(api, asked.which) };
  }, [api, key]);
  const { state: loaded, set, reload, problem } = useLoaded(load, { keep: true });
  const state = useMemo(
    (): Loaded<MealsShopping> =>
      loaded.kind === 'ready' ? { kind: 'ready', value: loaded.value.list } : loaded,
    [loaded],
  );
  useEffect(() => platform.on('app.foreground', reload), [platform, reload]);

  const latest = useRef(load);
  latest.current = load;
  const refresh = async (): Promise<void> => {
    const asked = latest.current;
    onChanged?.();
    const fresh = await asked();
    if (latest.current === asked) set(fresh);
  };
  // Until the answer is here, the list shown is the one from before.
  const isCurrent = loaded.kind === 'ready' && loaded.value.key === key;
  return { state, problem, refresh, isCurrent };
}

/** Sending what is new, and noting here that it was sent. */
function useSending(say: Said['say']) {
  const { api } = useServices();
  const reminders = useReminders();
  const [unnoted, setUnnoted] = useState<Unnoted | null>(null);
  const note = (lines: SentLine[]): void =>
    say(
      () => recordSent(api, lines),
      () => setUnnoted(null),
    );

  async function send({ texts, lines }: ToSend): Promise<void> {
    const added = await reminders.send(texts);
    setUnnoted({ lines, added });
    if (added) note(lines);
  }
  function noteSent(): void {
    reminders.clear();
    if (unnoted) note(unnoted.lines);
  }
  return {
    reminders,
    canSend: !reminders.sending && !unnoted?.added,
    send: (what: ToSend) => void send(what),
    noteSent: unnoted && noteSent,
  };
}

export function useBuying(which: WhichMeals, options: ListOptions = {}): Buying {
  const { api } = useServices();
  const { state, problem: notFresh, refresh, isCurrent } = useList(which, options);
  const { problem, saving, ticks, say, tick } = useSaying(refresh);
  const sending = useSending(say);
  return {
    ...sending,
    // The list says what is missing, so it has to be how things were left.
    canSend: sending.canSend && isCurrent && !saving,
    state,
    problem: problem ?? notFresh,
    isTicked: ({ id, inHouse }) => ticks[id] ?? inHouse,
    tick: ({ id, plans }, inHouse) => {
      tick(id, inHouse);
      say(() => markLine(api, id, plans, inHouse ? 'have' : 'undo-have'));
    },
    useSpare: ({ id, plans, spareChecks }) => say(() => useSpareFor(api, id, plans, spareChecks)),
    useFrozen: ({ id, plans }, offer) => say(() => useFrozenFor(api, id, plans, offer)),
    useCupboard: ({ id, plans }, find) => say(() => useCupboardFor(api, id, plans, find)),
    notInCupboard: ({ id, plans }) => say(() => markLine(api, id, plans, 'not-in-cupboard')),
    clearSpare: (line) => say(() => clearSpare(api, line)),
    bring: (lines) => say(() => recordBought(api, lines)),
  };
}
