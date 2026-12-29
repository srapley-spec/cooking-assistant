import type { AllergenTag } from '../recipe/allergen-view.ts';
import './allergen-tags.css';
import { StatusFlag } from './status-flag.tsx';
import { Caption } from './text.tsx';

/** What is known of each allergen, and why. */
export function AllergenTags({ allergens }: { allergens: AllergenTag[] }) {
  return (
    <>
      {allergens.map(({ id, flag, detail }) => (
        <div key={id} class="allergen-tag">
          <StatusFlag {...flag} />
          <Caption>{detail}</Caption>
        </div>
      ))}
    </>
  );
}
