import type { JpegImage } from '@cooking-assistant/core';
import type { ComponentChildren } from 'preact';
import './photo-pages.css';
import { Caption } from './text.tsx';

interface PhotoProps {
  image: JpegImage;
  name: string;
  actualSize?: boolean;
}

export function Photo({ image, name, actualSize }: PhotoProps) {
  return (
    <img
      class={actualSize ? undefined : 'photo-page__picture'}
      src={`data:${image.type};base64,${image.data}`}
      alt={name}
    />
  );
}

export interface PhotoPage {
  id: string;
  image: JpegImage;
}

interface PhotoPagesProps {
  pages: PhotoPage[];
  /** What can be done with a photo, given its name. */
  action: (page: PhotoPage, name: string) => ComponentChildren;
}

/** The photos a recipe is read from, numbered in the order they are read. */
export function PhotoPages({ pages, action }: PhotoPagesProps) {
  return (
    <ol class="photo-pages">
      {pages.map((page, index) => (
        <li key={page.id} class="photo-page">
          <Photo image={page.image} name={`Photo ${index + 1}`} />
          <Caption>{index + 1}</Caption>
          {action(page, `photo ${index + 1}`)}
        </li>
      ))}
    </ol>
  );
}
