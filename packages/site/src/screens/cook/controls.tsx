import { useState } from 'preact/hooks';
import { AloudSwitch } from '../../components/aloud-switch.tsx';
import { Button, LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { NewTimer } from '../../components/new-timer.tsx';
import { RunningLate } from '../../components/running-late.tsx';
import { Switch } from '../../components/switch.tsx';
import { Caption, CardTitle } from '../../components/text.tsx';
import type { CookView } from '../../cook/cook-view.ts';
import type { CookPage } from '../../cook/use-cook-page.ts';
import { ROUTES } from '../../routes.ts';

interface Props {
  view: CookView;
  page: CookPage;
}

export function Speaker({ view, page }: Props) {
  if (view.speakerOn === null) return null;
  return (
    <Card>
      <Switch
        label="Kitchen speaker alerts"
        on={view.speakerOn}
        disabled={page.saving}
        onChange={page.setSpeaker}
      />
      <Caption>
        {view.speakerOn
          ? 'If no phone or iPad has said an alert, the kitchen speaker says it.'
          : 'Off for this cook. Alerts come from your own devices only.'}
      </Caption>
    </Card>
  );
}

export function Finish({ page }: { page: CookPage }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button cook onPress={() => setAsking(true)}>
        Finish the cook
      </Button>
    );
  }
  return (
    <Card>
      <CardTitle>Finish the cook?</CardTitle>
      <Caption>Every timer and alert stops. This cannot be undone.</Caption>
      <Button kind="primary" cook disabled={page.saving} onPress={page.finish}>
        Finish now
      </Button>
      <Button cook onPress={() => setAsking(false)}>
        Keep cooking
      </Button>
    </Card>
  );
}

/** What changes the whole cook, not one step of it. */
export function Controls({ view, page }: Props) {
  return (
    <>
      <RunningLate shifted={view.shifted} disabled={page.saving} onShift={page.shift} />
      <Card>
        <CardTitle>Add a timer</CardTitle>
        <NewTimer disabled={page.saving} onAdd={page.addTimer} />
      </Card>
      <Card>
        <AloudSwitch {...page.aloud} />
      </Card>
      <Speaker view={view} page={page} />
      <LinkButton cook href={ROUTES.now}>
        Show only the current step
      </LinkButton>
      <Finish page={page} />
    </>
  );
}
