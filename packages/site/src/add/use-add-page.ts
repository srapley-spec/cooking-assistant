import { MAX_RECIPE_PHOTOS, type AssistantJobs } from '@cooking-assistant/core';
import { useEffect, useState } from 'preact/hooks';
import { useAssistant, type Conversation } from '../assistant/use-assistant.ts';
import { ASSISTANT_PROBLEMS } from '../assistant/words.ts';
import type { ProblemWords } from '../loading/problem-text.ts';
import { toFile } from '../photos/to-jpeg.ts';
import { usePhotoPages, type PhotoPages } from '../photos/use-photo-pages.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { useServices } from '../services.ts';
import { linkIn } from './link-in.ts';
import { useShared } from './use-shared.ts';

const DRAFT_READY =
  'Draft ready. Check it against where it came from. Nothing is saved until then.';
/**
 * Reading a recipe takes minutes, and it may go on after the app stops waiting. Sending it again
 * would then leave two drafts of one recipe.
 */
const PROBLEMS: ProblemWords = {
  ...ASSISTANT_PROBLEMS,
  offline:
    'No answer came back. Check the connection. If it was sent, the recipe may still arrive, so look in Waiting for you on Home in a few minutes before sending it again.',
  conflict:
    'This recipe is still being read. It should be in Waiting for you on Home in a few minutes.',
};
const NO_DRAFT = 'No recipe came back. Try again, or add it another way.';
const READ_PHOTOS = 'Read the recipe in what I have photographed.';
const PHOTO_LIMIT = {
  max: MAX_RECIPE_PHOTOS,
  tooMany: `One recipe can have ${MAX_RECIPE_PHOTOS} photos at most. The rest were left out.`,
};
const SHARED_PHOTO = 'The photo you shared';

/** What goes with the words: the link among them, and the person's own notes if they gave any. */
function sentWith(text: string, notes: string): AssistantJobs['capture'] {
  const link = linkIn(text);
  return { ...(link !== undefined && { link }), ...(notes !== '' && { notes }) };
}

/** Where the recipe comes from. Null until the person has said. */
export type Way = 'photos' | 'link' | 'words' | null;

export interface AddPage {
  way: Way;
  choose: (way: 'link' | 'words') => void;
  /** Back to the choice, with nothing kept. */
  startAgain: () => void;
  /** On to the next recipe: whatever was shared with the app next, or else the choice. */
  another: () => void;
  photos: PhotoPages;
  conversation: Conversation;
  /** What the person wants changed or remembered, whichever way the recipe comes. */
  notes: string;
  setNotes: (notes: string) => void;
  /** Whether there is enough to make a recipe from. */
  ready: boolean;
  /** The id of the draft that came back. */
  draft: string | null;
  /** How many more recipes were shared with the app and wait their turn. */
  waiting: number;
}

/**
 * The draft is what was asked for, so it opens by itself. Only when more shared recipes are
 * waiting does this screen stay, so that the next one can be started from it.
 */
function useOpenDraft(draft: string | null, waiting: number): void {
  const { address } = useServices();
  useEffect(() => {
    if (draft !== null && waiting === 0) address.go(withQuery(ROUTES.drafts, { id: draft }));
  }, [address, draft, waiting]);
}

export function useAddPage(): AddPage {
  const [typed, setTyped] = useState<'link' | 'words' | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const photos = usePhotoPages(PHOTO_LIMIT);
  const way = photos.pages.length > 0 ? 'photos' : typed;

  const conversation = useAssistant({
    job: 'capture',
    context: (text) => sentWith(text, notes.trim()),
    pictures:
      way === 'photos'
        ? { images: photos.pages.map(({ image }) => image), ask: READ_PHOTOS }
        : null,
    problems: PROBLEMS,
    inWords: (reply) => (reply.draft ? DRAFT_READY : NO_DRAFT),
    onReply: (reply) => setDraft(reply.draft?.id ?? null),
  });

  const toChoice = () => {
    photos.clear();
    setTyped(null);
    setDraft(null);
    conversation.again();
  };
  const startAgain = () => {
    toChoice();
    setNotes('');
  };

  // The way stays chosen under an answer, so this covers an answer on the screen too.
  const inUse = way !== null || photos.preparing;

  const { waiting, next } = useShared(inUse, ({ text, photo }) => {
    // What is shared is another recipe, so notes left from the one before do not go with it.
    setNotes('');
    if (text !== null) {
      // Words can hold a link and more besides, and the box for a link has only one line.
      setTyped(linkIn(text) === text.trim() ? 'link' : 'words');
      conversation.setText(text);
    }
    if (photo) photos.add([toFile(photo, SHARED_PHOTO)]);
  });

  useOpenDraft(draft, waiting);

  return {
    way,
    choose: setTyped,
    startAgain,
    another: () => {
      startAgain();
      void next();
    },
    photos: {
      ...photos,
      // Taking away the last one goes back to the choice. Notes stay, for a better photo of it.
      remove: (id) => (photos.pages.length > 1 ? photos.remove(id) : toChoice()),
    },
    conversation,
    notes,
    setNotes,
    ready:
      conversation.canSend &&
      !photos.preparing &&
      (way !== 'link' || linkIn(conversation.text) !== undefined),
    draft,
    waiting,
  };
}
