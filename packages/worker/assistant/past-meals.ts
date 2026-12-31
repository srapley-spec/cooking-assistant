/** What was said and loved at past meals, for a job about what to make next. */
import type { Target } from '@cooking-assistant/core';
import config from '../config/assistant.json';
import { recipesTo } from '../cooks/step-path.ts';
import type { Library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { allFeedback, type StoredFeedback } from '../store/feedback.ts';
import { listHearts } from '../store/hearts.ts';

export const NOT_SAVED = 'a dish that is no longer saved';

/** For something with no name. Its id is never sent: it can hold a name that nothing would hide. */
const UNNAMED: Readonly<Record<Target['level'], string>> = {
  menu: 'the whole meal',
  course: 'one course',
  recipe: NOT_SAVED,
  step: NOT_SAVED,
};

function nameOf({ level, id }: Target, { recipes, menus }: Library): string | undefined {
  if (level === 'course') return undefined;
  if (level === 'menu') return menus[id]?.name;
  return recipes[level === 'step' ? (recipesTo(id).at(-1) ?? '') : id]?.name;
}

/** The newest, as many as there is room for. */
function latest(said: StoredFeedback[]): StoredFeedback[] {
  let length = 0;
  return said.slice(0, config.maxPastFeedback).filter(({ text }) => {
    length += text.length;
    return length <= config.maxPastFeedbackLength;
  });
}

/** By the name of each dish. Never who said or loved it, and `hide` takes out any name used. */
export async function pastMeals(env: Env, books: Library, hide: (text: string) => string) {
  const [said, hearts] = await Promise.all([allFeedback(env), listHearts(env)]);
  const loved = hearts.flatMap(({ target }) => nameOf(target, books) ?? []);
  return {
    feedback: latest(said).map(({ target, text, verdict }) => ({
      about: target ? hide(nameOf(target, books) ?? UNNAMED[target.level]) : UNNAMED.menu,
      verdict,
      text: hide(text),
    })),
    loved: [...new Set(loved)].map(hide),
  };
}
