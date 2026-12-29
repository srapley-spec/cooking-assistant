import { Card } from './card.tsx';
import { LinkRow, Rows, type LinkRowProps } from './rows.tsx';
import { Label } from './text.tsx';

/** A titled list of links. With nothing in it, it is not drawn. */
export function RowsCard({ title, rows }: { title: string; rows: LinkRowProps[] }) {
  if (rows.length === 0) return null;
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
