/** Keeps a conversation while its tab is open, so that looking at a recipe does not lose it. */
import { MAX_MESSAGES, type MealIdea } from '@cooking-assistant/core';

/** One thing the person said, and what came back. */
export interface Turn {
  asked: string;
  answer: string;
  ideas: MealIdea[];
  /** A fixed reply, sent while no model is connected. */
  example: boolean;
}

export interface Talk {
  /** The ids of whoever is eating. With none, everybody listed counts. */
  eating: string[];
  turns: Turn[];
}

export const NEW_TALK: Talk = { eating: [], turns: [] };
export const messagesLeft = ({ turns }: Talk): number => MAX_MESSAGES - turns.length;

type TabStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
/** Change the number when `Talk` changes, so that an older one is not read as this one. */
const KEY = 'new-recipe-talk-1';

export function keptTalk(storage: TabStorage): Talk {
  const kept = storage.getItem(KEY);
  return kept === null ? NEW_TALK : (JSON.parse(kept) as Talk);
}

/** For whoever signs in next on the same screen. */
export const forgetTalk = (storage: TabStorage): void => storage.removeItem(KEY);

export function keepTalk(storage: TabStorage, talk: Talk): void {
  if (talk.turns.length === 0) forgetTalk(storage);
  else storage.setItem(KEY, JSON.stringify(talk));
}
