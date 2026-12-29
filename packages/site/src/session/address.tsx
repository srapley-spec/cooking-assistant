import type { JSX } from 'preact';
import { LinkButton } from '../components/button.tsx';
import { Page } from '../components/page.tsx';
import { valueIn } from '../query.ts';
import { ROUTES } from '../routes.ts';
import { useServices } from '../services.ts';

/** An address that has lost the part that says what to show. */
function NothingToShow() {
  return (
    <Page title="Nothing to show">
      <p>This address does not say what to open.</p>
      <LinkButton href={ROUTES.home}>Go to Home</LinkButton>
    </Page>
  );
}

/** Reads the query once, and draws the screen when `find` finds there what it needs. */
export const fromAddress = <T,>(
  find: (valueOf: (name: string) => string | undefined) => T | undefined,
  Screen: (props: { of: T }) => JSX.Element,
  Otherwise: () => JSX.Element = NothingToShow,
) =>
  function AddressScreen() {
    const { search } = useServices().address;
    const found = find((name) => valueIn(search, name));
    return found === undefined ? <Otherwise /> : <Screen of={found} />;
  };
