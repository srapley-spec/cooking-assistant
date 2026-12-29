import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Field } from '../../components/field.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { RemovableRows } from '../../components/removable-rows.tsx';
import { RowsCard } from '../../components/rows-card.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import type { DevicesView } from '../../session/devices-view.ts';
import type { DevicesPage } from '../../session/use-devices-page.ts';
import { InviteCard } from './invite-card.tsx';
import { MeCard } from './me-card.tsx';

interface ReadyProps {
  view: DevicesView;
  page: DevicesPage;
}

/** Asked for only when the device signed in a while ago. */
function Show({ page: { showing } }: { page: DevicesPage }) {
  if (showing.by === 'code') {
    return (
      <Field
        label="Household code, to add or invite"
        value={showing.code}
        onInput={showing.setCode}
        autocomplete="off"
      />
    );
  }
  if (showing.by === 'none') return null;
  return <Button onPress={showing.typeInstead}>No Face ID here? Type the household code</Button>;
}

function Passkeys({ view, page }: ReadyProps) {
  return (
    <Card label="Face ID and Touch ID">
      <SectionTitle>Face ID and Touch ID</SectionTitle>
      <Caption>
        A passkey signs in a new device with a face, a finger or a passcode. Removing one signs
        nothing out.
      </Caption>
      <RemovableRows rows={view.passkeys} disabled={page.busy} onRemove={page.remove} />
      {page.add && (
        <Button disabled={page.busy || !page.showing.ready} onPress={page.add}>
          Add Face ID or Touch ID
        </Button>
      )}
    </Card>
  );
}

function Devices({ view, page }: ReadyProps) {
  if (view.devices.length === 0) return null;
  return (
    <Card label="Other signed-in devices">
      <SectionTitle>Other signed-in devices</SectionTitle>
      <Caption>If you lose one, sign it out here, and remove any passkey you do not know.</Caption>
      <RemovableRows rows={view.devices} disabled={page.busy} onRemove={page.remove} />
    </Card>
  );
}

function Assistants({ view, page }: ReadyProps) {
  if (view.assistants.length === 0) return null;
  return (
    <Card label="Voice assistants">
      <SectionTitle>Voice assistants</SectionTitle>
      <RemovableRows rows={view.assistants} disabled={page.busy} onRemove={page.remove} />
    </Card>
  );
}

/**
 * What is one person's own: their picture, their options, and Face ID and signing out.
 * It lists every way into the app, so that a lost phone can be shut out of all of them.
 */
export function DevicesScreen({ page }: { page: DevicesPage }) {
  return (
    <Page title="You and this device">
      <Notice>{page.problem}</Notice>
      <LoadedView state={page.state}>
        {(view) => (
          <>
            <MeCard view={view} page={page} />
            {view.tastes && (
              <RowsCard
                title="Your options"
                rows={[
                  {
                    href: view.tastes,
                    title: 'How you like things',
                    detail: 'Your tastes, and anything you cannot have',
                  },
                ]}
              />
            )}
            <Show page={page} />
            <Passkeys view={view} page={page} />
            {page.inviting && (
              <InviteCard
                inviting={page.inviting}
                invitees={view.invitees}
                disabled={page.busy || !page.showing.ready}
              />
            )}
            <Devices view={view} page={page} />
            <Assistants view={view} page={page} />
          </>
        )}
      </LoadedView>
    </Page>
  );
}
