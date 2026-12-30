import { Card } from './card.tsx';
import { CardRow, LinkRow, Rows, type LinkRowProps } from './rows.tsx';
import { Label } from './text.tsx';

interface RowsCardProps {
  title: string;
  rows: LinkRowProps[];
  /** For recipes: each on a card of its own, as in a tin, where one card for the lot is the rule. */
  apart?: boolean;
}

/** A titled list of links. With nothing in it, it is not drawn. */
export function RowsCard({ title, rows, apart }: RowsCardProps) {
  if (rows.length === 0) return null;
  if (apart) {
    return (
      <section class="rows-apart" aria-label={title}>
        <Label>{title}</Label>
        <Rows apart>
          {rows.map((row) => (
            <CardRow key={row.href} {...row} />
          ))}
        </Rows>
      </section>
    );
  }
  return (
    <Card label={title}>
      <Label>{title}</Label>
      <Rows>
        {rows.map((row) => (
          <LinkRow key={row.href} {...row} />
        ))}
      </Rows>
    </Card>
  );
}
