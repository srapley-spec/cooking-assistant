import { Button } from './button.tsx';
import './offer-row.css';

interface OfferRowProps {
  text: string;
  action: string;
  /** Spoken name, because several rows have the same words on their button. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

/** One line and the one thing to do about it. */
export function OfferRow({ text, action, label, onPress, disabled }: OfferRowProps) {
  return (
    <li class="row offer-row">
      <span>{text}</span>
      <Button label={label} disabled={disabled} onPress={onPress}>
        {action}
      </Button>
    </li>
  );
}
