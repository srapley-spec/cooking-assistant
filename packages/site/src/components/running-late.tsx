import cook from '../config/cook.json';
import { count } from '../format/words.ts';
import { Button } from './button.tsx';
import { Card } from './card.tsx';
import './running-late.css';
import { Caption, CardTitle } from './text.tsx';

interface RunningLateProps {
  /** How far the meal has been moved so far. Negative when it was brought forward. */
  shifted: number;
  onShift: (minutes: number) => void;
  disabled?: boolean;
}

function sofar(shifted: number): string {
  if (shifted === 0) return 'Moves every step that has not started, and the time you eat.';
  const direction = shifted > 0 ? 'later' : 'earlier';
  return `Moved ${count(Math.abs(shifted), 'minute')} ${direction} so far.`;
}

/** Moves the rest of the meal. It knows nothing about the meal: the screen decides what moves. */
export function RunningLate({ shifted, onShift, disabled }: RunningLateProps) {
  return (
    <Card>
      <CardTitle>Running late?</CardTitle>
      <Caption>{sofar(shifted)}</Caption>
      <div class="running-late" role="group" aria-label="Move the meal">
        {cook.lateMinutes.map((minutes) => (
          <Button
            key={minutes}
            cook
            disabled={disabled}
            label={`+${minutes} min: ${minutes} minutes later`}
            onPress={() => onShift(minutes)}
          >
            {`+${minutes} min`}
          </Button>
        ))}
        <Button
          cook
          disabled={disabled}
          label={`−${cook.earlierMinutes} min: ${cook.earlierMinutes} minutes earlier`}
          onPress={() => onShift(-cook.earlierMinutes)}
        >
          {`−${cook.earlierMinutes} min`}
        </Button>
      </div>
    </Card>
  );
}
