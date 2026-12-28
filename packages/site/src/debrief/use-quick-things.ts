import type { Verdict } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { addFeedback, addPhoto, removePhoto } from '../api/assistant.ts';
import type { Option } from '../components/choices.tsx';
import { readable } from '../format/words.ts';
import { useSaving } from '../loading/use-saving.ts';
import { toJpeg } from '../photos/to-jpeg.ts';
import { useServices } from '../services.ts';
import type { Subject } from './debrief-view.ts';

export const VERDICT_OPTIONS: { id: Verdict; label: string }[] = [
  { id: 'keep', label: 'Keep it' },
  { id: 'change', label: 'Change it' },
  { id: 'note', label: 'Just a note' },
];

export interface QuickThings {
  about: Subject | undefined;
  subjects: Option[];
  selectedSubject: string;
  selectSubject: (id: string) => void;
  /** Who is speaking. Null on a shared device until somebody says. */
  by: string | null;
  people: Option[];
  setBy: (person: string) => void;
  verdict: Verdict;
  setVerdict: (id: string) => void;
  saveLine: (text: string) => void;
  savePhoto: (photo: File) => void;
  removePhoto: (id: string) => void;
  saving: boolean;
  problem: string | null;
}

interface Setting {
  cook: string;
  subjects: Subject[];
  /** The person who uses this device, or null when everyone does. */
  owner: string | null;
  people: string[];
  /** Asks for the debrief again, with what was just saved in it. */
  reload: () => void;
}

/** The things that need no assistant: a line, a photo, and what and who they are about. */
export function useQuickThings({ cook, subjects, owner, people, reload }: Setting): QuickThings {
  const { api } = useServices();
  const [chosen, setChosen] = useState(0);
  const [by, setBy] = useState(owner);
  const [verdict, setVerdict] = useState<Verdict>('note');
  const { saving, problem, run } = useSaving();
  const about = subjects[chosen];

  const save = (work: () => Promise<unknown>) =>
    void run(async () => {
      await work();
      reload();
    });

  return {
    about,
    subjects: subjects.map(({ name }, index) => ({ id: String(index), label: name })),
    selectedSubject: String(chosen),
    selectSubject: (id) => setChosen(Number(id)),
    by,
    people: people.map((id) => ({ id, label: readable(id) })),
    setBy,
    verdict,
    setVerdict: (id) =>
      setVerdict(VERDICT_OPTIONS.find((option) => option.id === id)?.id ?? 'note'),
    saveLine: (text) => {
      if (!about || by === null) return;
      save(() => addFeedback(api, cook, { by, target: about.target, text, verdict }));
    },
    savePhoto: (photo) => {
      if (!about) return;
      const { target } = about;
      save(async () => addPhoto(api, { image: await toJpeg(photo), target, cook }));
    },
    removePhoto: (id) => save(() => removePhoto(api, id)),
    saving,
    problem,
  };
}
