import { StatusFlag, type Flag } from './status-flag.tsx';
import { Card } from './card.tsx';
import { Label } from './text.tsx';
import './ingredient-list.css';

export interface IngredientRowProps {
  id: string;
  quantity: string;
  /** Quantity and item together, for text and markup. */
  line: string;
  item: string;
  note: string | undefined;
  flag: Flag | undefined;
}

export interface IngredientGroup {
  name: string | null;
  rows: IngredientRowProps[];
}

function IngredientRow({ quantity, item, note, flag }: IngredientRowProps) {
  return (
    <li class="row ingredient">
      <span class="ingredient__quantity">{quantity}</span>
      <span class="ingredient__item">
        {item}
        {note && <span class="caption">{note}</span>}
        {flag && <StatusFlag {...flag} />}
      </span>
    </li>
  );
}

export function IngredientList({ groups }: { groups: IngredientGroup[] }) {
  return (
    <>
      {groups.map((group) => (
        <Card key={group.name ?? ''} rows>
          {group.name && (
            <div class="group-name">
              <Label>{group.name}</Label>
            </div>
          )}
          <ul>
            {group.rows.map((row) => (
              <IngredientRow key={row.id} {...row} />
            ))}
          </ul>
        </Card>
      ))}
    </>
  );
}
