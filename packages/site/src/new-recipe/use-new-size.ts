/** Asks how much a new recipe should make, every time, before it is written. */
import type { HowMuchWanted, MealIdea } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { firstSize, wantedFrom, type NewSize } from './new-size.ts';
import type { TalkPage } from './use-talk.ts';
import { YOUR_RECIPE } from './use-resumed.ts';

export interface SizeQuestion {
  /** What is to be written. */
  name: string;
  size: NewSize;
  pick: (size: NewSize) => void;
  /** Nothing can be made of what is typed. */
  isUnclear: boolean;
  confirm: () => void;
  cancel: () => void;
}

interface Asking {
  idea: MealIdea | undefined;
  size: NewSize;
}

export function useNewSize({ talk, text, write }: TalkPage, eating: number) {
  const [asking, setAsking] = useState<Asking | null>(null);
  const ask = (idea?: MealIdea): void => {
    const said = [...talk.turns.map(({ asked }) => asked), ...(idea ? [] : [text])];
    setAsking({ idea, size: firstSize(said, eating) });
  };
  const start = (wanted: HowMuchWanted | null): void => {
    if (!asking || !wanted) return;
    setAsking(null);
    write(wanted, asking.idea);
  };
  const wanted = asking && wantedFrom(asking.size);
  const question: SizeQuestion | null = asking && {
    name: asking.idea?.name ?? YOUR_RECIPE,
    size: asking.size,
    pick: (size) => setAsking({ ...asking, size }),
    isUnclear: wanted === null,
    confirm: () => start(wanted),
    cancel: () => setAsking(null),
  };
  return { ask, question };
}
