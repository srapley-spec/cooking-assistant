import type { StoredPhoto } from '@cooking-assistant/core';
import type { ComponentChildren } from 'preact';
import type { DishLook } from '../library/dish-look.ts';
import { useInSight } from '../photos/use-in-sight.ts';
import { usePicture } from '../photos/use-picture.ts';
import { classes } from './classes.ts';
import './dish-picture.css';
import { dishTab, Tab, tabbed } from './tab.tsx';

/** `row` for a square in a list, `tile` on a shelf, `card` across the top of a recipe. */
export type PictureShape = 'row' | 'tile' | 'card';

/** A plate, for a dish nobody has photographed yet. */
const Plate = () => (
  <svg class="dish-picture__plate" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="5" />
  </svg>
);

interface PhotoProps {
  photo: StoredPhoto;
  shape: PictureShape;
  /** What it is of, where the words beside it do not say. */
  of: string;
}

/** Fetched once it is nearly on the screen. Until then, or if it cannot be, the tile shows. */
function Photo({ photo, shape, of }: PhotoProps) {
  const { place, seen } = useInSight<HTMLSpanElement>();
  const address = usePicture(seen ? (shape === 'card' ? photo.url : photo.small) : null);
  return (
    <span class="dish-picture__photo" ref={place}>
      {address === null ? <Plate /> : <img src={address} alt={of} />}
    </span>
  );
}

interface DishPictureProps {
  look: DishLook;
  shape: PictureShape;
  of?: string;
  /** What can be done about the picture, on the picture. */
  children?: ComponentChildren;
}

/** The picture of a dish: the household's own photo, or a tile in its type of meal's colour. */
export function DishPicture({ look, shape, of = '', children }: DishPictureProps) {
  const { photo, tone, meal } = look;
  const picture = (
    <span
      class={classes(
        'dish-picture',
        `dish-picture--${shape}`,
        tone !== null && `dish-picture--tone-${tone}`,
        photo !== null && 'dish-picture--photo',
      )}
    >
      {photo ? <Photo key={photo.id} photo={photo} shape={shape} of={of} /> : <Plate />}
      {children}
    </span>
  );
  // Across the top of a recipe it is the head of the card, so it wears the card's tab.
  if (shape !== 'card' || tone === null || meal === null) return picture;
  return (
    <span class={classes('dish-picture-tabbed', tabbed(dishTab(tone)))}>
      <Tab>{meal}</Tab>
      {picture}
    </span>
  );
}
