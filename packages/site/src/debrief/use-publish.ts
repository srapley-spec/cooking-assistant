import type { CookRecord, PublishChoice } from '@cooking-assistant/core';
import { useCallback, useState } from 'preact/hooks';
import { getRecordPreview, publishCook } from '../api/assistant.ts';
import { ApiFailure } from '../api/client.ts';
import type { ProblemWords } from '../loading/problem-text.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import type { DebriefView } from './debrief-view.ts';
import type { DebriefKnown } from './use-debrief-page.ts';

const PROBLEMS: ProblemWords = {
  offline: 'No answer came back, so it may have been published. Open this page again to check.',
  unavailable: 'The place finished cooks are published to is not set up yet.',
};

export interface Publish {
  /** The public record for the choices as they stand. Never one for earlier choices. */
  record: Loaded<CookRecord>;
  notes: boolean;
  setNotes: (on: boolean) => void;
  feedback: boolean;
  setFeedback: (on: boolean) => void;
  photos: DebriefView['photos'];
  hasPhoto: (id: string) => boolean;
  setPhoto: (id: string, on: boolean) => void;
  /** Something a person wrote or photographed is switched on. */
  hasWords: boolean;
  publish: () => void;
  canPublish: boolean;
  /** Changes when there is something new to look at before agreeing. */
  asks: number;
  problem: string | null;
}

interface Setting {
  known: DebriefKnown;
  /** How many times something has been saved here: each may change the record. */
  saves: number;
  onPublished: () => void;
}

/** The Worker says what is wrong with this very record, which no fixed words could. */
async function inWorkerWords<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (!(error instanceof ApiFailure) || !['invalid', 'conflict'].includes(error.code))
      throw error;
    const text = [error.message, ...error.details.map(({ message }) => message)].join(' ');
    throw new ApiFailure('invalid', text, error.details);
  }
}

/**
 * What people wrote and photographed stays private unless it is switched on here, and nothing can
 * be published until the record on the screen is the one that these choices make.
 */
export function usePublish({ known, saves, onPublished }: Setting): Publish {
  const { api } = useServices();
  const cook = known.cook.id;
  const [notes, setNotes] = useState(false);
  const [feedback, setFeedback] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [tries, setTries] = useState(0);
  const { saving, problem, run } = useSaving(undefined, PROBLEMS);

  const { photos } = known.view;
  // A photo that was switched on and then removed is no longer one of these.
  const picked = photos.map(({ id }) => id).filter((id) => chosen.includes(id));
  // Held as text, because a new object each time would fetch it again.
  const key = JSON.stringify({ choice: { notes, feedback, photos: picked }, saves, tries });
  const load = useCallback(async () => {
    const { choice } = JSON.parse(key) as { choice: PublishChoice };
    return { key, choice, ...(await inWorkerWords(getRecordPreview(api, cook, choice))) };
  }, [api, cook, key]);
  const { state } = useLoaded(load);
  const shown = state.kind === 'ready' && state.value.key === key ? state.value : null;

  function toRecord(): Loaded<CookRecord> {
    if (shown) return { kind: 'ready', value: shown.record };
    return state.kind === 'failed' ? state : { kind: 'loading' };
  }

  async function publish(): Promise<void> {
    if (!shown) return;
    const done = await run(async () => {
      await inWorkerWords(
        publishCook(api, cook, { ...shown.choice, fingerprint: shown.fingerprint }),
      );
    });
    if (done) onPublished();
    else setTries((n) => n + 1);
  }

  return {
    record: toRecord(),
    notes,
    setNotes,
    feedback,
    setFeedback,
    photos,
    hasPhoto: (id) => picked.includes(id),
    setPhoto: (id, on) =>
      setChosen((all) => (on ? [...all, id] : all.filter((photo) => photo !== id))),
    hasWords: notes || feedback || picked.length > 0,
    publish: () => void publish(),
    asks: tries,
    canPublish: shown !== null && !saving,
    problem,
  };
}
