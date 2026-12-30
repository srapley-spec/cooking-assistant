import { MadeUp } from '../components/cooked-box.tsx';
import { DishPicture } from '../components/dish-picture.tsx';
import type { DishLook } from '../library/dish-look.ts';
import type { NamedRecipe } from './actions-place.ts';

/** The household's photo is private, so all the page itself knows is the tile. */
export const tileOf = ({ tone }: Pick<NamedRecipe, 'tone'>): DishLook => ({ photo: null, tone });

/** What is above the recipe before any script has run, and for anyone not signed in. */
export function AsBuilt({ recipe }: { recipe: Pick<NamedRecipe, 'tone' | 'madeUp'> }) {
  return (
    <>
      <DishPicture look={tileOf(recipe)} shape="card" />
      {recipe.madeUp && <MadeUp />}
    </>
  );
}
