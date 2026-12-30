import type { ComponentChildren } from 'preact';
import { Button } from './button.tsx';
import './offer-row.css';

interface OfferRowProps {
  text: string;
  action: string;
  /** Spoken name, because several rows have the same words on their button. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** More about it, under its line. */
  children?: ComponentChildren;
}

/** One line and the one thing to do about it. */
export function OfferRow({ text, action, label, onPress, disabled, children }: OfferRowProps) {
  return (
    <li class="row offer-row">
      <span>
        {text}
        {children}
      </span>
      <Button label={label} disabled={disabled} onPress={onPress}>
        {action}
      </Button>
    </li>
  );
}
