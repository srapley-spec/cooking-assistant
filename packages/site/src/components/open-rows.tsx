import { Card } from './card.tsx';
import { LinkRow, Rows } from './rows.tsx';
import { Caption, SectionTitle } from './text.tsx';
import { useDetailFits } from './use-detail-fits.ts';

export interface OpenRow {
  id: string;
  name: string;
  detail: string;
  href: string;
}

interface OpenRowsProps {
  title: string;
  rows: OpenRow[];
  /** Said when there are none. */
  empty: string;
  current: string | undefined;
  onOpen: (id: string) => void;
}

/** Rows that each open beside the list where there is room, and on a page of their own elsewhere. */
export function OpenRows({ title, rows, empty, current, onOpen }: OpenRowsProps) {
  const fits = useDetailFits();
  return (
    <Card label={title}>
      <SectionTitle>{title}</SectionTitle>
      {rows.length === 0 && <Caption>{empty}</Caption>}
      <Rows>
        {rows.map(({ id, name, detail, href }) => (
          <LinkRow
            key={id}
            href={href}
            title={name}
            detail={detail}
            current={id === current}
            onOpen={fits ? () => onOpen(id) : undefined}
          />
        ))}
      </Rows>
    </Card>
  );
}
