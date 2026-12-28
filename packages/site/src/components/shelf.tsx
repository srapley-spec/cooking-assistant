import { CardTitle, Caption, Label, SectionTitle } from './text.tsx';
import './shelf.css';

export interface TileProps {
  href: string;
  kind: string;
  title: string;
  detail: string;
  photo?: string;
}

export function RecipeTile({ href, kind, title, detail, photo }: TileProps) {
  return (
    <a class="tile" href={href}>
      {photo && <img class="tile__photo" src={photo} alt="" loading="lazy" />}
      <Label>{kind}</Label>
      <CardTitle>{title}</CardTitle>
      <Caption>{detail}</Caption>
    </a>
  );
}

interface ShelfProps {
  title: string;
  tiles: TileProps[];
  /** What to say when the shelf is empty. */
  empty: string;
  seeAll?: string;
}

/** A few of something, side by side, with a way to the rest. */
export function Shelf({ title, tiles, empty, seeAll }: ShelfProps) {
  return (
    <section class="shelf">
      <header class="shelf__head">
        <SectionTitle>{title}</SectionTitle>
        {seeAll && (
          <a class="text-link" href={seeAll} aria-label={`See all: ${title}`}>
            See all
          </a>
        )}
      </header>
      {tiles.length === 0 ? (
        <p class="shelf__empty">{empty}</p>
      ) : (
        <ul class="shelf__tiles">
          {tiles.map((tile) => (
            <li key={tile.href}>
              <RecipeTile {...tile} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
