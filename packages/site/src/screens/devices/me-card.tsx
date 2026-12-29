import { FACES, type Face } from '@cooking-assistant/core';
import { Avatar, FacePicture } from '../../components/avatar.tsx';
import { Card } from '../../components/card.tsx';
import { Choices, type Option } from '../../components/choices.tsx';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import type { DevicesView } from '../../session/devices-view.ts';
import type { DevicesPage } from '../../session/use-devices-page.ts';
import './me-card.css';

const NAMES: Record<Face, string> = { tousled: 'Glasses', wavy: 'Long hair', hooded: 'Hood' };
const PICTURES = FACES.map((id): Option<Face> => ({
  id,
  label: NAMES[id],
  picture: <FacePicture face={id} />,
}));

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
          options={PICTURES}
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
