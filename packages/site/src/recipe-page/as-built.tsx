import { MadeUp } from '../components/cooked-box.tsx';
import { PublicPicture } from '../components/public-picture.tsx';
import type { DishLook } from '../library/dish-look.ts';
import type { NamedRecipe } from './actions-place.ts';

/** The household's photo is private, so the page itself knows only what anyone may see. */
export const publicLook = ({ tone, meal, found }: NamedRecipe): DishLook => ({
  photo: null,
  found,
  tone,
  meal,
});

/** What is above the recipe before any script has run, and for anyone not signed in. */
export function AsBuilt({ recipe }: { recipe: NamedRecipe }) {
  return (
    <>
      <PublicPicture name={recipe.name} look={publicLook(recipe)} />
      {recipe.madeUp && <MadeUp />}
    </>
  );
}
