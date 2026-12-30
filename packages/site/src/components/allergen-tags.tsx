import type { AllergenTag, AllergenWay } from '../recipe/allergen-view.ts';
import './allergen-tags.css';
import { Card } from './card.tsx';
import { StatusFlag } from './status-flag.tsx';
import { Caption, Label } from './text.tsx';

/** What is known of each allergen, and why. Where it can be made without, that leads to how. */
export function AllergenTags({ allergens }: { allergens: AllergenTag[] }) {
  return (
    <>
      {allergens.map(({ id, flag, detail, way }) => (
        <div key={id} class="allergen-tag">
          <span class="allergen-tag__flags">
            <StatusFlag {...flag} />
            {way && (
              <a href={`#${way.anchor}`}>
                <StatusFlag {...way.flag} />
              </a>
            )}
          </span>
          <Caption>{detail}</Caption>
        </div>
      ))}
    </>
  );
}

function Footnote({ way: { anchor, title, lines, warning } }: { way: AllergenWay }) {
  return (
    <section id={anchor} aria-label={title}>
      <Card>
        <Label>{`* ${title}`}</Label>
        <ul class="recipe__gaps">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <Caption>{warning}</Caption>
      </Card>
    </section>
  );
}

/** How to make it without each allergen it has, at the foot of the recipe. */
export function AllergenFootnotes({ allergens }: { allergens: AllergenTag[] }) {
  return <>{allergens.map(({ id, way }) => way && <Footnote key={id} way={way} />)}</>;
}
