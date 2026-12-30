import type { DishLook } from '../library/dish-look.ts';
import { DishPicture } from './dish-picture.tsx';
import './dish-photo.css';
import { PictureCredit } from './picture-credit.tsx';

/** Somebody else's may be a near match, so it is not said to be a photo of the dish. */
export const pictureOf = (name: string, { photo }: DishLook): string =>
  photo ? `Photo of ${name}` : `Picture for ${name}`;

/** What anyone may see across the top of a recipe: a picture and who took it, or the tile. */
export function PublicPicture({ name, look }: { name: string; look: DishLook }) {
  return (
    <div class="dish-photo">
      <DishPicture look={look} shape="card" of={pictureOf(name, look)} />
      <PictureCredit look={look} />
    </div>
  );
}
