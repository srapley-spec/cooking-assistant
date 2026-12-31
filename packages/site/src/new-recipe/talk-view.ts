/** What the screen shows for a conversation at one moment. */
import type { MealIdea } from '@cooking-assistant/core';
import type { Option } from '../components/choices.tsx';
import { inWords } from '../format/words.ts';
import type { Talk, Turn } from './kept-talk.ts';
import { YOUR_RECIPE, type Doing } from './use-resumed.ts';

export interface TalkView {
  /** Nothing has been said yet. */
  isNew: boolean;
  /** Whose needs count, once something has been said. */
  whom: string | null;
  earlier: Turn[];
  /** The latest thing the person said, answered or not. */
  asked: string | null;
  /** The latest reply, while nothing newer has been asked. */
  reply: Turn | null;
  offers: MealIdea[];
  thinking: boolean;
  /** The name of the recipe being written. */
  writing: string | null;
  /** The Worker has the request, so the recipe is written whatever happens to this page. */
  canLeave: boolean;
  problem: string | null;
}

function forWhom(people: Option[], eating: string[]): string | null {
  if (people.length === 0) return null;
  const names = people.filter(({ id }) => eating.includes(id)).map(({ label }) => label);
  return names.length === 0 ? 'For everyone in People' : `For ${inWords(names)}`;
}

/** What has been asked and not answered yet. */
const waitingOn = (doing: Doing): string | null => ('asked' in doing ? doing.asked : null);

function lastSaid({ turns }: Talk, waiting: string | null) {
  const reply = waiting === null ? (turns.at(-1) ?? null) : null;
  return {
    reply,
    earlier: reply ? turns.slice(0, -1) : turns,
    asked: waiting ?? reply?.asked ?? null,
    offers: reply?.ideas ?? [],
  };
}

export function talkView(talk: Talk, doing: Doing, people: Option[]): TalkView {
  const said = lastSaid(talk, waitingOn(doing));
  const isNew = said.asked === null;
  return {
    ...said,
    isNew,
    whom: isNew ? null : forWhom(people, talk.eating),
    thinking: doing.state === 'thinking',
    writing: doing.state === 'writing' ? (doing.idea?.name ?? doing.name ?? YOUR_RECIPE) : null,
    canLeave: doing.state === 'writing' && doing.kept === true,
    problem: doing.state === 'failed' ? doing.problem : null,
  };
}
