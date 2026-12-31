import type { ComponentChildren } from 'preact';
import { Button } from './button.tsx';
import { classes } from './classes.ts';
import './removable-rows.css';
import { Rows } from './rows.tsx';

interface OrderedRow {
  id: string;
  title: string;
  /** More about it, under its name. */
  about?: ComponentChildren;
}

interface OrderedRowsProps {
  rows: OrderedRow[];
  onEarlier: (id: string) => void;
  onRemove: (id: string) => void;
}

/** Rows whose order matters, that can each go up one or be taken out. For what is not saved yet. */
export function OrderedRows({ rows, onEarlier, onRemove }: OrderedRowsProps) {
  return (
    <Rows>
      {rows.map(({ id, title, about }, at) => (
        <li key={id} class={classes('row', 'removable')}>
          <span class="row__text">
            <span>{title}</span>
            {about}
          </span>
          <span class="removable__actions">
            <Button
              label={`Move up: ${title}`}
              unavailable={at === 0}
              onPress={() => onEarlier(id)}
            >
              Move up
            </Button>
            <Button label={`Take off: ${title}`} onPress={() => onRemove(id)}>
              Take off
            </Button>
          </span>
        </li>
      ))}
    </Rows>
  );
}
