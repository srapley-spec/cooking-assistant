import { useState } from 'preact/hooks';
import { addNote } from '../api/assistant.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import type { GapView } from './debrief-view.ts';

export interface Gaps {
  /** What was saved for a gap answered here. */
  savedFor: (gap: GapView) => string | undefined;
  answer: (gap: GapView, text: string) => void;
  saving: boolean;
  problem: string | null;
}

const questionOf = ({ about, text }: GapView): string => [about, text].filter(Boolean).join(': ');

/** An answer is kept as a note with the question beside it. The record itself stays as it was. */
export function useGaps(cook: string, by: string | null): Gaps {
  const { api } = useServices();
  const [answered, setAnswered] = useState<ReadonlyMap<string, string>>(new Map());
  const { saving, problem, run } = useSaving();
  return {
    savedFor: (gap) => answered.get(questionOf(gap)),
    answer: (gap, answer) =>
      void run(async () => {
        if (by === null) return;
        const question = questionOf(gap);
        await addNote(api, cook, { by, text: `${question} ${answer}` });
        setAnswered((all) => new Map(all).set(question, answer));
      }),
    saving,
    problem,
  };
}
