import { Button } from './button.tsx';
import { Card } from './card.tsx';
import './notice.css';

interface UndoStripProps {
  undo: { text: string; back: () => void } | null;
  disabled: boolean;
  /** Stays in sight down a long list. */
  inSight?: boolean;
}

/** What was just done, with one tap to take it back. Always there, so that it is read out. */
export function UndoStrip({ undo, disabled, inSight = false }: UndoStripProps) {
  return (
    <div class={inSight ? 'notice notice--in-sight' : undefined} role="status">
      {undo && (
        <Card tone="sunken">
          <p>{undo.text}</p>
          <Button label="Undo that" onPress={undo.back} disabled={disabled}>
            Undo
          </Button>
        </Card>
      )}
    </div>
  );
}
