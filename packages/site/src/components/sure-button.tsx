import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Button } from './button.tsx';
import './sure-button.css';

interface SureButtonProps {
  children: ComponentChildren;
  /** What cannot be undone, or has to be done first, in a sentence. */
  warning: string;
  /** The words on the button that does it. */
  yes: string;
  no: string;
  onSure: () => void;
  /** Spoken name of the first button, where several have the same words on them. */
  label?: string | undefined;
  disabled?: boolean | undefined;
}

/** For something that cannot be undone, or should not be done without a look: it takes a second tap, in another place. */
export function SureButton({
  children,
  warning,
  yes,
  no,
  onSure,
  label,
  disabled,
}: SureButtonProps) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button label={label} disabled={disabled} onPress={() => setAsking(true)}>
        {children}
      </Button>
    );
  }
  return (
    <div class="sure" role="group" aria-label={warning}>
      <p>{warning}</p>
      <Button kind="primary" onPress={() => setAsking(false)}>
        {no}
      </Button>
      <Button disabled={disabled} onPress={onSure}>
        {yes}
      </Button>
    </div>
  );
}
