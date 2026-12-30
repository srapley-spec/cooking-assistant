/** Who loves what, as the screens show it. */
import type { Heart, HeartList, Target } from '@cooking-assistant/core';
import type { HeartView, Lover } from '../components/hearts.tsx';

export const NO_HEARTS: HeartList = { people: [], hearts: [] };

export const isFor =
  (by: string, target: Target) =>
  (heart: Heart): boolean =>
    heart.by === by && heart.target.level === target.level && heart.target.id === target.id;

/** Everyone who has a heart to give, and whether they gave it to this. */
export const toHeartViews = ({ people, hearts }: HeartList, target: Target): HeartView[] =>
  people.map(({ id: by, name, face = null }) => ({
    by,
    name,
    face,
    initial: name.charAt(0).toUpperCase(),
    on: hearts.some(isFor(by, target)),
  }));

/** Only those who love it. */
export const loversOf = (list: HeartList, target: Target): Lover[] =>
  toHeartViews(list, target).filter(({ on }) => on);
