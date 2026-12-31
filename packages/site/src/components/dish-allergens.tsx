import type { DishOffer } from '../menu/dish-offers.ts';
import { StatusFlag } from './status-flag.tsx';

/** What is known about allergens in a dish, in full, under its name in a row that has buttons. */
export function DishAllergens({ allergens, canBeMade }: Omit<DishOffer, 'id' | 'name'>) {
  if (!allergens && canBeMade.length === 0) return null;
  return (
    <span class="row__text">
      {allergens && <span class="caption row__allergens">{allergens}</span>}
      {canBeMade.map((flag) => (
        <span key={flag.text}>
          <StatusFlag {...flag} />
        </span>
      ))}
    </span>
  );
}
