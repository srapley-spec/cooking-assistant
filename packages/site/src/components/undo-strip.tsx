import { Button } from './button.tsx';
import { Card } from './card.tsx';

interface UndoStripProps {
  undo: { text: string; back: () => void } | null;
  disabled: boolean;
}

/** What was just done, with one tap to take it back. Always there, so that it is read out. */
export function UndoStrip({ undo, disabled }: UndoStripProps) {
  return (
    <div role="status">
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
