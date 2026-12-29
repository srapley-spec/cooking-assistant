import type { FrozenCheck, FrozenOffer } from '@cooking-assistant/core';
import { OfferRow } from './offer-row.tsx';
import { SureButton } from './sure-button.tsx';

interface FrozenOfferProps {
  offer: FrozenOffer;
  onUse: () => void;
}

/** Somebody eating cannot have something, and nobody has said it is not in this. */
function ToCheck({ offer, checks, onUse }: FrozenOfferProps & { checks: FrozenCheck[] }) {
  return (
    <li class="row offer-row offer-row--check">
      <p>{`In the freezer: ${offer.text}`}</p>
      {checks.map(({ message }) => (
        <p key={message}>{message}</p>
      ))}
      <SureButton
        warning="Read the packet or the label first. If you can’t tell, leave it and buy some."
        yes={offer.isMeasured ? 'I’ve checked, use it' : 'I’ve checked, and it is enough'}
        no="Leave it"
        label={`Check it: ${offer.text}, from the freezer`}
        onSure={onUse}
      >
        Check it
      </SureButton>
    </li>
  );
}

/** "1 big bag" cannot be set against 200 g, so then the person says whether it is enough. */
export function FrozenOfferRow({ offer, onUse }: FrozenOfferProps) {
  const { thing, text, isMeasured, checks } = offer;
  if (checks) {
    // Another thing, or another need, has to be looked at from the start.
    const about = JSON.stringify([thing, checks]);
    return <ToCheck key={about} offer={offer} checks={checks} onUse={onUse} />;
  }
  const action = isMeasured ? 'Use it' : 'Yes, use it';
  return (
    <OfferRow
      text={`In the freezer: ${text}${isMeasured ? '' : '. Is that enough?'}`}
      action={action}
      label={`${action}: ${text}, from the freezer`}
      onPress={onUse}
    />
  );
}
