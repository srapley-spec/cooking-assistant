import type { Offer } from '../session/use-letting-in.ts';
import { Button } from './button.tsx';

/** Asked of a person who has just been let in, however that was. */
export function PasskeyOffer({ offer, busy }: { offer: Offer; busy: boolean }) {
  return (
    <>
      <p>
        Next time, on this or another of your devices, sign in with Face ID or Touch ID. Nothing to
        remember or type.
      </p>
      <Button kind="primary" disabled={busy} onPress={offer.accept}>
        Set up Face ID or Touch ID
      </Button>
      <Button disabled={busy} onPress={offer.decline}>
        Not now
      </Button>
    </>
  );
}
