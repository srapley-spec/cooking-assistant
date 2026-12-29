import { AddForm } from '../../components/add-form.tsx';
import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { RemovableRows } from '../../components/removable-rows.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import type { DevicesView } from '../../session/devices-view.ts';
import type { DevicesPage } from '../../session/use-devices-page.ts';

interface ReadyProps {
  view: DevicesView;
  page: DevicesPage;
}

function AddHere({ view, page }: ReadyProps) {
  const { add } = page;
  if (!add) return null;
  if (view.needsProof) {
    return (
      <AddForm
        label="Household code, to add your passkey"
        button="Add Face ID or Touch ID"
        disabled={page.busy}
        onAdd={add}
      />
    );
  }
  return (
    <Button disabled={page.busy} onPress={() => void add()}>
      Add Face ID or Touch ID
    </Button>
  );
}

function Passkeys({ view, page }: ReadyProps) {
  return (
    <Card label="Face ID and Touch ID">
      <SectionTitle>Face ID and Touch ID</SectionTitle>
      <Caption>
        A passkey signs in a new device with a face, a finger or a passcode, instead of the
        household code. Removing one signs nothing out.
      </Caption>
      <RemovableRows rows={view.passkeys} disabled={page.busy} onRemove={page.remove} />
      <AddHere view={view} page={page} />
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

/** Every way into the app, so that a lost phone can be shut out of all of them. */
export function DevicesScreen({ page }: { page: DevicesPage }) {
  return (
    <Page title="Signing in">
      <Notice>{page.problem}</Notice>
      <LoadedView state={page.state}>
        {(view) => (
          <>
            <Passkeys view={view} page={page} />
            <Card label="Signed-in devices">
              <SectionTitle>Signed-in devices</SectionTitle>
              <Caption>
                If you lose one, sign it out here, and remove any passkey you do not know.
              </Caption>
              <RemovableRows rows={view.devices} disabled={page.busy} onRemove={page.remove} />
            </Card>
            <Assistants view={view} page={page} />
          </>
        )}
      </LoadedView>
    </Page>
  );
}
