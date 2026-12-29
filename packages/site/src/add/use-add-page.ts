import { MAX_RECIPE_PHOTOS } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { useAssistant, type Conversation } from '../assistant/use-assistant.ts';
import { usePhotoPages, type PhotoPages } from '../photos/use-photo-pages.ts';
import { linkIn } from './link-in.ts';

const DRAFT_READY =
  'Draft ready. Check it against where it came from. Nothing is saved until then.';
const NO_DRAFT = 'No recipe came back. Try again, or add it another way.';
const READ_PHOTOS = 'Read the recipe in what I have photographed.';
const PHOTO_LIMIT = {
  max: MAX_RECIPE_PHOTOS,
  tooMany: `One recipe can have ${MAX_RECIPE_PHOTOS} photos at most. The rest were left out.`,
};

/** Where the recipe comes from. Null until the person has said. */
export type Way = 'photos' | 'link' | 'words' | null;

export interface AddPage {
  way: Way;
  choose: (way: 'link' | 'words') => void;
  /** Back to the choice, with nothing kept. */
  startAgain: () => void;
  photos: PhotoPages;
  conversation: Conversation;
  /** Whether there is enough to make a recipe from. */
  ready: boolean;
  /** The id of the draft that came back. */
  draft: string | null;
}

export function useAddPage(): AddPage {
  const [typed, setTyped] = useState<'link' | 'words' | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const photos = usePhotoPages(PHOTO_LIMIT);
  const way = photos.pages.length > 0 ? 'photos' : typed;

  const conversation = useAssistant({
    job: 'capture',
    context: (text) => {
      const link = linkIn(text);
      return link === undefined ? {} : { link };
    },
    pictures:
      way === 'photos'
        ? { images: photos.pages.map(({ image }) => image), ask: READ_PHOTOS }
        : null,
    inWords: (reply) => (reply.draft ? DRAFT_READY : NO_DRAFT),
    onReply: (reply) => setDraft(reply.draft?.id ?? null),
  });

  const startAgain = () => {
    photos.clear();
    setTyped(null);
    setDraft(null);
    conversation.again();
  };

  return {
    way,
    choose: setTyped,
    startAgain,
    photos: {
      ...photos,
      // Taking away the last one goes back to the choice, where an earlier failure means nothing.
      remove: (id) => (photos.pages.length > 1 ? photos.remove(id) : startAgain()),
    },
    conversation,
    ready:
      conversation.canSend &&
      !photos.preparing &&
      (way !== 'link' || linkIn(conversation.text) !== undefined),
    draft,
  };
}
