import type { JpegImage } from '@cooking-assistant/core';
import { Button } from './button.tsx';
import './photo-pages.css';
import { Caption } from './text.tsx';

interface PhotoPagesProps {
  pages: { id: string; image: JpegImage }[];
  remove: (id: string) => void;
}

/** Photos about to be sent, numbered in the order they will be read. */
export function PhotoPages({ pages, remove }: PhotoPagesProps) {
  return (
    <ol class="photo-pages">
      {pages.map(({ id, image }, index) => (
        <li key={id} class="photo-page">
          <img
            class="photo-page__picture"
            src={`data:${image.type};base64,${image.data}`}
            alt={`Photo ${index + 1}`}
          />
          <Caption>{index + 1}</Caption>
          <Button label={`Remove photo ${index + 1}`} onPress={() => remove(id)}>
            Remove
          </Button>
        </li>
      ))}
    </ol>
  );
}
