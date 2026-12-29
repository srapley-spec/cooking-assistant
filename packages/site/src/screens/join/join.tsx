import { Button, LinkButton } from '../../components/button.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { PasskeyOffer } from '../../components/passkey-offer.tsx';
import { ROUTES } from '../../routes.ts';
import type { JoinPage } from '../../session/use-join-page.ts';

const NOTHING_TO_DO = {
  already:
    'This device is signed in already, so you can start. To let somebody else in, send them the link.',
  'no-invite': 'This link is not complete. Ask for another, or sign in.',
};

function Stage({ page }: { page: JoinPage }) {
  const { stage, offer } = page;
  if (offer) return <PasskeyOffer offer={offer} busy={page.busy} />;
  if (stage !== 'ask') {
    return (
      <>
        <p>{NOTHING_TO_DO[stage]}</p>
        <LinkButton href={ROUTES.home}>Go to Home</LinkButton>
      </>
    );
  }
  return (
    <>
      <p>You have been invited to save recipes, plan meals and cook here.</p>
      <Button kind="primary" disabled={page.busy} onPress={page.join}>
        Join
      </Button>
    </>
  );
}

export function JoinScreen({ page }: { page: JoinPage }) {
  return (
    <Page title="Welcome">
      <Notice>{page.problem}</Notice>
      <Stage page={page} />
    </Page>
  );
}
