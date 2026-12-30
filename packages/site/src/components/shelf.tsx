import { CardTitle, Caption, Label, SectionTitle } from './text.tsx';
import type { DishLook } from '../library/dish-look.ts';
import { CookedMark } from './cooked-mark.tsx';
import { DishPicture } from './dish-picture.tsx';
import { Lovers, type Lover } from './hearts.tsx';
import './shelf.css';

export interface TileProps {
  href: string;
  kind: string;
  title: string;
  detail: string;
  /** For a recipe: its picture. */
  look?: DishLook;
  /** For a recipe: whether anybody here has cooked it, where that is known. */
  cooked?: boolean | undefined;
  /** Who has given it a heart, where that is what the shelf is about. */
  lovers?: Lover[];
}

/**
 * One card on a shelf. Each thing on it has a line of its own that every card on the shelf shares
 * (shelf.css), so the same thing is at the same height all the way along.
 */
export function RecipeTile({ href, kind, title, detail, look, cooked, lovers }: TileProps) {
  return (
    <a class="tile" href={href}>
      {look && <DishPicture look={look} shape="tile" />}
      <Label>{kind}</Label>
      <CardTitle clamped>{title}</CardTitle>
      {cooked !== undefined && (
        <span class="tile__cooked">
          <CookedMark cooked={cooked} />
        </span>
      )}
      <Caption>{detail}</Caption>
      {lovers && (
        <span class="tile__lovers">
          <Lovers lovers={lovers} />
        </span>
      )}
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
