import type { FrozenOffer } from '@cooking-assistant/core';
import { CheckedOfferRow } from './checked-offer.tsx';
import { OfferRow } from './offer-row.tsx';

interface FrozenOfferProps {
  offer: FrozenOffer;
  onUse: () => void;
}

/** "1 big bag" cannot be set against 200 g, so then the person says whether it is enough. */
export function FrozenOfferRow({ offer, onUse }: FrozenOfferProps) {
  const { thing, text, isMeasured, checks } = offer;
  if (checks) {
    return (
      <CheckedOfferRow
        // Another thing has to be looked at from the start.
        key={thing}
        text={`In the freezer: ${text}`}
        checks={checks}
        yes={isMeasured ? 'I’ve checked, use it' : 'I’ve checked, and it is enough'}
        label={`Check it: ${text}, from the freezer`}
        onUse={onUse}
      />
    );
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
