import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Caption, Label } from '../../components/text.tsx';
import type { WarningsView } from '../../cook/warnings-view.ts';

interface Props {
  warnings: WarningsView;
  saving: boolean;
  onShift: (minutes: number) => void;
}

function Lines({ lines }: { lines: string[] }) {
  return (
    <ul>
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

function Behind({ warnings: { behind }, saving, onShift }: Props) {
  if (!behind) return null;
  return (
    <Card tone="planned">
      <p>{behind.text}</p>
      <Button cook disabled={saving} onPress={() => onShift(behind.minutes)}>
        {`Move the meal ${behind.minutes} min later`}
      </Button>
    </Card>
  );
}

function Early({ warnings: { early }, saving, onShift }: Props) {
  if (!early) return null;
  return (
    <Card tone="planned">
      <p>{early.text}</p>
      <Button cook disabled={saving} onPress={() => onShift(-early.minutes)}>
        {`Eat ${early.minutes} min earlier`}
      </Button>
    </Card>
  );
}

/** What to act on before any timer. Announced to a screen reader when it appears. */
export function Warnings(props: Props) {
  const { cooling, broken, noLimit } = props.warnings;
  return (
    <>
      <div role="alert">
        {cooling.length > 0 && (
          <Card tone="safety">
            <Label tone="safety">Food safety</Label>
            <Lines lines={cooling} />
          </Card>
        )}
      </div>
      <div class="cook__group" role="status">
        {broken.length > 0 && (
          <Card tone="planned">
            <Label>No longer works</Label>
            <Lines lines={broken} />
          </Card>
        )}
        <Behind {...props} />
        <Early {...props} />
      </div>
      {noLimit && <Caption>{noLimit}</Caption>}
    </>
  );
}
