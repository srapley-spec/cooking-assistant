import { ROUTES } from '../routes.ts';
import { LinkButton } from './button.tsx';

/** The way in to adding a recipe, said the same wherever it is offered. */
export function AddRecipeLink() {
  return <LinkButton href={ROUTES.add}>Add a recipe from a photo or a link</LinkButton>;
}
