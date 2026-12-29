import type { FrozenCheck } from '@cooking-assistant/core';
import './offer-row.css';
import { SureButton } from './sure-button.tsx';

interface CheckedOfferProps {
  text: string;
  checks: FrozenCheck[];
  /** The words on the button that uses it. */
  yes: string;
  /** Spoken name of the first button, because several rows have the same words on theirs. */
  label: string;
  onUse: () => void;
}

/** Food that is here already, which somebody eating may not be able to have: it takes two taps. */
export function CheckedOfferRow({ text, checks, yes, label, onUse }: CheckedOfferProps) {
  return (
    <li class="row offer-row offer-row--check">
      <p>{text}</p>
      {checks.map(({ message }) => (
        <p key={message}>{message}</p>
      ))}
      <SureButton
        // Another need has to be looked at from the start.
        key={checks.map(({ message }) => message).join(' ')}
        warning="Read the packet or the label first. If you can’t tell, leave it and buy some."
        yes={yes}
        no="Leave it"
        label={label}
        onSure={onUse}
      >
        Check it
      </SureButton>
    </li>
  );
}
