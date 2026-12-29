import { classes } from './classes.ts';
import { ConfirmButton } from './confirm-button.tsx';
import './removable-rows.css';
import { Rows } from './rows.tsx';

interface Removable {
  id: string;
  title: string;
  detail: string;
  /** What the first press says, and the second. */
  remove: string;
  sure: string;
}

interface RemovableRowsProps<Row extends Removable> {
  rows: Row[];
  disabled: boolean;
  onRemove: (row: Row) => void;
}

/** Rows that can each be taken away, with a second press. */
export function RemovableRows<Row extends Removable>({
  rows,
  disabled,
  onRemove,
}: RemovableRowsProps<Row>) {
  return (
    <Rows>
      {rows.map((row) => (
        <li key={row.id} class={classes('row', 'removable')}>
          <span class="row__text">
            <span>{row.title}</span>
            <span class="caption">{row.detail}</span>
          </span>
          <span class="removable__actions">
            <ConfirmButton sure={row.sure} disabled={disabled} onConfirm={() => onRemove(row)}>
              {row.remove}
            </ConfirmButton>
          </span>
        </li>
      ))}
    </Rows>
  );
}
