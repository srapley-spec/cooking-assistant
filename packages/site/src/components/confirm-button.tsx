import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Button } from './button.tsx';

interface ConfirmButtonProps {
  children: ComponentChildren;
  /** What the second press says, such as "Yes, remove Robin". */
  sure: string;
  onConfirm: () => void;
  /** Spoken name of the first press, where the words on it are too few to stand alone. */
  label?: string;
  disabled?: boolean;
}

/** For something that cannot be undone: it takes a second press, in a different place. */
export function ConfirmButton({ children, sure, onConfirm, disabled, label }: ConfirmButtonProps) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button disabled={disabled} label={label} onPress={() => setAsking(true)}>
        {children}
      </Button>
    );
  }
  return (
    <>
      <Button kind="primary" onPress={() => setAsking(false)}>
        Keep
      </Button>
      <Button
        disabled={disabled}
        onPress={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {sure}
      </Button>
    </>
  );
}
