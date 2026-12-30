import type { StoredPhoto } from '@cooking-assistant/core';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { DishLook } from '../library/dish-look.ts';
import type { FoundPicture } from '../catalogue/catalogue.ts';
import { useInSight } from '../photos/use-in-sight.ts';
import { usePicture } from '../photos/use-picture.ts';
import { classes } from './classes.ts';
import './dish-picture.css';
import { PictureCredit } from './picture-credit.tsx';
import { dishTab, Tab, tabbed } from './tab.tsx';

/** `row` for a square in a list, `tile` on a shelf, `card` across the top of a recipe. */
export type PictureShape = 'row' | 'tile' | 'card';

/** A plate, for a dish with no picture yet. */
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

interface FoundProps extends Omit<PhotoProps, 'photo'> {
  found: FoundPicture;
  onFailed: () => void;
}

/** Public, so the browser fetches it by itself. */
function Found({ found, shape, of, onFailed }: FoundProps) {
  const image = useRef<HTMLImageElement>(null);
  // A recipe's own page is built with the picture on it, which can fail before the script is here.
  useEffect(() => {
    if (image.current?.complete && image.current.naturalWidth === 0) onFailed();
  }, []);
  return (
    <span class="dish-picture__photo">
      <img
        ref={image}
        src={shape === 'card' ? found.url : found.small}
        alt={of}
        loading="lazy"
        onError={onFailed}
      />
    </span>
  );
}

/** The picture found for a dish, unless its own photo is there to show or this one cannot be. */
function useFound({ photo, found }: DishLook) {
  const [failed, setFailed] = useState<string | null>(null);
  const usable = photo === null && found !== null && found.url !== failed ? found : null;
  return { found: usable, onFailed: () => setFailed(found?.url ?? null) };
}

interface DishPictureProps {
  look: DishLook;
  shape: PictureShape;
  of?: string;
  /** What can be done about the picture, on the picture. */
  children?: ComponentChildren;
}

/** Across the top of a recipe it is the head of the card, so it wears the card's tab. */
function Tabbed({ look: { tone, meal }, children }: Pick<DishPictureProps, 'look' | 'children'>) {
  if (tone === null || meal === null) return <>{children}</>;
  return (
    <span class={classes('dish-picture-tabbed', tabbed(dishTab(tone)))}>
      <Tab>{meal}</Tab>
      {children}
    </span>
  );
}

/** The picture of a dish: the household's own photo, one found, or a tile in its meal's colour. */
export function DishPicture({ look, shape, of = '', children }: DishPictureProps) {
  const { photo, tone } = look;
  const { found, onFailed } = useFound(look);
  const shown = photo ? (
    <Photo key={photo.id} photo={photo} shape={shape} of={of} />
  ) : (
    found && <Found key={found.url} found={found} shape={shape} of={of} onFailed={onFailed} />
  );
  const picture = (
    <span
      class={classes(
        'dish-picture',
        `dish-picture--${shape}`,
        tone !== null && `dish-picture--tone-${tone}`,
        shown !== null && 'dish-picture--photo',
      )}
    >
      {shown ?? <Plate />}
      {children}
    </span>
  );
  if (shape !== 'card') return picture;
  return (
    <>
      <Tabbed look={look}>{picture}</Tabbed>
      {found && <PictureCredit found={found} />}
    </>
  );
}
