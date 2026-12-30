import { MadeUp } from '../components/cooked-box.tsx';
import { DishPicture } from '../components/dish-picture.tsx';
import type { DishLook } from '../library/dish-look.ts';
import type { NamedRecipe } from './actions-place.ts';

/** The household's photo is private, so all the page itself knows is the tile. */
export const tileOf = ({ tone, meal }: Pick<NamedRecipe, 'tone' | 'meal'>): DishLook => ({
  photo: null,
  tone,
  meal,
});

/** What is above the recipe before any script has run, and for anyone not signed in. */
export function AsBuilt({ recipe }: { recipe: Pick<NamedRecipe, 'tone' | 'meal' | 'madeUp'> }) {
  return (
    <>
      <DishPicture look={tileOf(recipe)} shape="card" />
      {recipe.madeUp && <MadeUp />}
    </>
  );
}
