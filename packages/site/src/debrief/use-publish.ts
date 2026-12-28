import type { CookRecord } from '@cooking-assistant/core';
import { useCallback, useState } from 'preact/hooks';
import { getRecordPreview, publishCook } from '../api/assistant.ts';
import type { ProblemWords } from '../loading/problem-text.ts';
import { useLoaded, type Loading } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';

const PROBLEMS: ProblemWords = {
  conflict: 'This cook has not ended yet. End it, then publish it.',
  unavailable: 'The place finished cooks are published to is not set up yet.',
};

export interface Publish {
  record: Loading<CookRecord>;
  notes: boolean;
  setNotes: (on: boolean) => void;
  feedback: boolean;
  setFeedback: (on: boolean) => void;
  hasPhoto: (id: string) => boolean;
  setPhoto: (id: string, on: boolean) => void;
  publish: () => void;
  saving: boolean;
  problem: string | null;
}

/** What people wrote and photographed stays private unless it is switched on here. */
export function usePublish(cook: string, onPublished: () => void): Publish {
  const { api } = useServices();
  const [notes, setNotes] = useState(false);
  const [feedback, setFeedback] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const { saving, problem, run } = useSaving(undefined, PROBLEMS);
  return {
    record: useLoaded(useCallback(() => getRecordPreview(api, cook), [api, cook])),
    notes,
    setNotes,
    feedback,
    setFeedback,
    hasPhoto: (id) => photos.includes(id),
    setPhoto: (id, on) =>
      setPhotos((all) => (on ? [...all, id] : all.filter((photo) => photo !== id))),
    publish: () =>
      void run(async () => {
        await publishCook(api, cook, { notes, feedback, photos });
        onPublished();
      }),
    saving,
    problem,
  };
}
