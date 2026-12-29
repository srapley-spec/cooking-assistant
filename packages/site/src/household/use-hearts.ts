import type { Heart, Target } from '@cooking-assistant/core';
import { useCallback } from 'preact/hooks';
import { getDeviceOwner, getHearts, setHeart } from '../api/assistant.ts';
import type { HeartView } from '../components/hearts.tsx';
import { readable } from '../format/words.ts';
import { useLoaded, type Loading } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import { membersOf } from './members.ts';

interface Known {
  people: string[];
  hearts: Heart[];
}

export interface HeartsFor {
  loading: Loading<Known>;
  problem: string | null;
  toggle: (by: string, on: boolean) => void;
}

const isFor =
  (by: string, target: Target) =>
  (heart: Heart): boolean =>
    heart.by === by && heart.target.level === target.level && heart.target.id === target.id;

export const toHeartViews = ({ people, hearts }: Known, target: Target): HeartView[] =>
  people.map((by) => ({ by, name: readable(by), on: hearts.some(isFor(by, target)) }));

/** Everyone's heart on one menu or recipe. */
export function useHearts(target: Target): HeartsFor {
  const { api } = useServices();
  const { problem, run } = useSaving();
  const load = useCallback(async () => {
    const [{ people }, hearts] = await Promise.all([getDeviceOwner(api), getHearts(api)]);
    return { people: membersOf(people), hearts };
  }, [api]);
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

  return { loading, problem, toggle };
}
