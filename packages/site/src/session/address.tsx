import type { JSX } from 'preact';
import { LinkButton } from '../components/button.tsx';
import { Page } from '../components/page.tsx';
import { ROUTES } from '../routes.ts';

const valueOf = (name: string): string | undefined =>
  new URLSearchParams(location.search).get(name) ?? undefined;

/** An address that has lost the part that says what to show. */
function NothingToShow() {
  return (
    <Page title="Nothing to show">
      <p>This address does not say what to open.</p>
      <LinkButton href={ROUTES.home}>Go to Home</LinkButton>
    </Page>
  );
}

/** Reads the query once, and draws the screen only when `find` finds what it needs there. */
export const fromAddress = <T,>(
  find: (valueOf: (name: string) => string | undefined) => T | undefined,
  Screen: (props: { of: T }) => JSX.Element,
) =>
  function AddressScreen() {
    const found = find(valueOf);
    return found === undefined ? <NothingToShow /> : <Screen of={found} />;
  };
