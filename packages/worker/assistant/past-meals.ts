/** What was said and loved at past meals, for a job about what to make next. */
import type { RecipeMap } from '@cooking-assistant/core';
import config from '../config/assistant.json';
import { targetName } from '../proposals/describe-people.ts';
import type { Env } from '../env.ts';
import { allFeedback } from '../store/feedback.ts';
import { listHearts } from '../store/hearts.ts';

/** By the name of each dish. Never who said or loved it, and `hide` takes out any name they used. */
export async function pastMeals(env: Env, recipes: RecipeMap, hide: (text: string) => string) {
  const [said, hearts] = await Promise.all([allFeedback(env), listHearts(env)]);
  return {
    feedback: said.slice(0, config.maxPastFeedback).map(({ target, text, verdict }) => ({
      about: targetName(target, recipes),
      verdict,
      text: hide(text),
    })),
    // A course's id, such as mains, would say nothing.
    loved: [
      ...new Set(
        hearts
          .filter(({ target }) => target.level !== 'course')
          .map(({ target }) => targetName(target, recipes)),
      ),
    ],
  };
}
