import { Avatar } from '../../components/avatar.tsx';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { FACE_OPTIONS } from '../../components/face-options.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import type { DevicesView } from '../../session/devices-view.ts';
import type { DevicesPage } from '../../session/use-devices-page.ts';
import './me-card.css';

/** Who this device is signed in as, their picture, and signing out. */
export function MeCard({ view, page }: { view: DevicesView; page: DevicesPage }) {
  const { me, here, isOnePersons } = view;
  return (
    <Card label="Signed in">
      <div class="me">
        <Avatar me={me} large />
        <div>
          <SectionTitle>{me.name}</SectionTitle>
          {here && <Caption>{`Signed in on ${here.title}`}</Caption>}
        </div>
      </div>
      {isOnePersons && (
        <Choices
          label="Your picture"
          options={FACE_OPTIONS}
          selected={me.face}
          onSelect={page.chooseFace}
          disabled={page.busy}
        />
      )}
      {here && (
        <ConfirmButton sure={here.sure} disabled={page.busy} onConfirm={() => page.remove(here)}>
          {here.remove}
        </ConfirmButton>
      )}
    </Card>
  );
}
