import type { JpegImage } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { useAssistant, type Conversation } from '../assistant/use-assistant.ts';
import { toBlob, toJpeg } from '../photos/to-jpeg.ts';
import { useShared } from './use-shared.ts';

const LINK = /https?:\/\/\S+/i;
const DRAFT_READY =
  'Draft ready. Check it against where it came from. Nothing is saved until then.';
const NO_DRAFT = 'No recipe came back. Try describing it another way.';
const READ_PHOTO = 'Read the recipe in this photo.';
const SHARED_PHOTO = 'the one you shared';
const NOT_A_PHOTO = 'That photo could not be read. Choose another.';

const count = (text: string, letter: string): number => text.split(letter).length - 1;

/** A closing bracket belongs to an address that opened one, as many encyclopedia pages do. */
function withoutPunctuation(link: string): string {
  const last = link.at(-1) ?? '';
  const stray = last === ')' ? count(link, ')') > count(link, '(') : /[.,;:!?\]]/.test(last);
  return stray ? withoutPunctuation(link.slice(0, -1)) : link;
}

/** The first web address in what was typed or pasted, without the full stop after it. */
export function linkIn(text: string): string | undefined {
  const link = LINK.exec(text)?.[0];
  return link && withoutPunctuation(link);
}

export interface AddPage {
  conversation: Conversation;
  photo: { name: string } | null;
  pickPhoto: (photo: File) => void;
  removePhoto: () => void;
  photoProblem: string | null;
  /** The id of the draft that came back. */
  draft: string | null;
  /** How many more recipes were shared with the app and wait their turn. */
  waiting: number;
}

export function useAddPage(): AddPage {
  const [photo, setPhoto] = useState<{ name: string; image: JpegImage } | null>(null);
  const [photoProblem, setPhotoProblem] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);

  const conversation = useAssistant({
    job: 'capture',
    context: (text) => {
      const link = linkIn(text);
      return link === undefined ? {} : { link };
    },
    picture: photo && { image: photo.image, ask: READ_PHOTO },
    inWords: (reply) => (reply.draft ? DRAFT_READY : NO_DRAFT),
    onReply: (reply) => setDraft(reply.draft?.id ?? null),
  });

  async function pickPhoto(file: Blob, name: string): Promise<void> {
    setPhotoProblem(null);
    try {
      setPhoto({ name, image: await toJpeg(file) });
    } catch {
      setPhotoProblem(NOT_A_PHOTO);
    }
  }

  const { text, setText } = conversation;
  // What was sent stays filled in under its answer, so this covers an answer on the screen too.
  const inUse = text !== '' || photo !== null;

  const { waiting, next } = useShared(inUse, async (thing) => {
    if (thing.text !== null) setText(thing.text);
    if (thing.photo) await pickPhoto(toBlob(thing.photo), SHARED_PHOTO);
  });

  return {
    conversation: {
      ...conversation,
      again: () => {
        setPhoto(null);
        setDraft(null);
        conversation.again();
        void next();
      },
    },
    photo,
    pickPhoto: (file) => void pickPhoto(file, file.name),
    removePhoto: () => setPhoto(null),
    photoProblem,
    draft,
    waiting,
  };
}
