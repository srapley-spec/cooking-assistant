import { Button } from './button.tsx';
import './said-list.css';
import { Caption } from './text.tsx';

export interface Said {
  id: string;
  text: string;
  detail: string | undefined;
}

/** Short facts that can each be taken away. */
export function SaidList({
  items,
  disabled,
  onRemove,
}: {
  items: Said[];
  disabled: boolean;
  onRemove: (id: string) => void;
}) {
  return (
    <ul class="said-list">
      {items.map(({ id, text, detail }) => (
        <li key={id} class="said-list__item">
          <span>
            {text}
            {detail && <Caption>{detail}</Caption>}
          </span>
          <Button label={`Remove ${text}`} disabled={disabled} onPress={() => onRemove(id)}>
            Remove
          </Button>
        </li>
      ))}
    </ul>
  );
}
