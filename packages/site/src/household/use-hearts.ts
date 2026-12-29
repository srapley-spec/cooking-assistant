import type { Heart, HeartList, Target } from '@cooking-assistant/core';
import { useCallback } from 'preact/hooks';
import { getHeartList, setHeart } from '../api/assistant.ts';
import type { HeartView } from '../components/hearts.tsx';
import { useLoaded, type Loading } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';

export interface HeartsFor {
  loading: Loading<HeartList>;
  /** While one is being saved, so that a tap on another is not lost. */
  busy: boolean;
  problem: string | null;
  toggle: (by: string, on: boolean) => void;
}

const isFor =
  (by: string, target: Target) =>
  (heart: Heart): boolean =>
    heart.by === by && heart.target.level === target.level && heart.target.id === target.id;

export const toHeartViews = ({ people, hearts }: HeartList, target: Target): HeartView[] =>
  people.map(({ id: by, name, face = null }) => ({
    by,
    name,
    face,
    initial: name.charAt(0).toUpperCase(),
    on: hearts.some(isFor(by, target)),
  }));

/** Everyone's heart on one menu or recipe. */
export function useHearts(target: Target): HeartsFor {
  const { api } = useServices();
  const { saving: busy, problem, run } = useSaving();
  const load = useCallback(() => getHeartList(api), [api]);
  const loading = useLoaded(load);

  const toggle = (by: string, on: boolean) =>
    void run(async () => {
      const heart = { by, target };
      await setHeart(api, heart, on);
      loading.change(({ people, hearts }) => {
        const others = hearts.filter((one) => !isFor(by, target)(one));
        return { people, hearts: on ? [...others, heart] : others };
      });
    });

  return { loading, busy, problem, toggle };
}
