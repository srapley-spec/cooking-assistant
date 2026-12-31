/** Keeps a conversation while its tab is open, so that looking at a recipe does not lose it. */
import { MAX_MESSAGES, type MealIdea } from '@cooking-assistant/core';
import { Kept, type KeyValueStorage } from '../live/kept.ts';

/** One thing the person said, and what came back. */
export interface Turn {
  asked: string;
  answer: string;
  ideas: MealIdea[];
  /** A fixed reply, sent while no model is connected. */
  example: boolean;
}

export interface Talk {
  /** The ids of whoever is eating. With none, whoever usually eats here counts. */
  eating: string[];
  turns: Turn[];
  /** A recipe being written in the background when the page was last open: what to ask about. */
  writing?: { work: string; name: string };
}

export const NEW_TALK: Talk = { eating: [], turns: [] };
export const messagesLeft = ({ turns }: Talk): number => MAX_MESSAGES - turns.length;

/** Change the number when `Talk` changes, so that an older one is not read as this one. */
const KEY = 'new-recipe-talk-1';

/** `storage` lasts as long as the tab. */
export const keptTalk = (storage: KeyValueStorage): Kept<Talk> => new Kept(storage, KEY);
