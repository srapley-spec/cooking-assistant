import type { PendingChange } from '@cooking-assistant/core';
import { Button } from './button.tsx';
import { Card } from './card.tsx';
import './change-list.css';
import { Label } from './text.tsx';

interface ChangeListProps {
  changes: PendingChange[];
  onSettle: (change: string, as: 'confirm' | 'undo') => void;
  disabled?: boolean;
}

/** What the voice assistant changed, until a person keeps it or takes it back. */
export function ChangeList({ changes, onSettle, disabled }: ChangeListProps) {
  if (changes.length === 0) return null;
  return (
    <Card tone="planned">
      <Label>Changed by the assistant</Label>
      <ul class="change-list">
        {changes.map(({ id, text }) => (
          <li key={id}>
            <p>{text}</p>
            <div class="tag-row">
              <Button
                cook
                disabled={disabled}
                label={`Keep: ${text}`}
                onPress={() => onSettle(id, 'confirm')}
              >
                Keep
              </Button>
              <Button
                cook
                disabled={disabled}
                label={`Undo: ${text}`}
                onPress={() => onSettle(id, 'undo')}
              >
                Undo
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
