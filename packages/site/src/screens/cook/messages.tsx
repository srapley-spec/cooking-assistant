import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { ChangeList } from '../../components/change-list.tsx';
import { Notice } from '../../components/notice.tsx';
import type { CookView } from '../../cook/cook-view.ts';
import type { CookPage } from '../../cook/use-cook-page.ts';
import type { Notifications } from '../../cook/use-notifications.ts';
import { Warnings } from './warnings.tsx';

function AlertsOff({ notifications }: { notifications: Notifications }) {
  if (notifications.state === 'settled') return null;
  if (notifications.state === 'denied') {
    return (
      <Card tone="planned">
        <p>
          Notifications are off for this app. Turn them on in Settings to hear about timers when
          this device is locked.
        </p>
      </Card>
    );
  }
  return (
    <Card tone="planned">
      <p>Let this device tell you when a timer ends, even when it is locked.</p>
      <Button kind="primary" cook onPress={notifications.allow}>
        Turn on notifications
      </Button>
    </Card>
  );
}

/** Whatever the person should know or settle before anything else on the screen. */
export function Messages({ view, page }: { view: CookView; page: CookPage }) {
  return (
    <>
      <Notice>{page.problem ?? view.notice}</Notice>
      <Warnings warnings={view.warnings} saving={page.saving} onShift={page.shift} />
      <AlertsOff notifications={page.notifications} />
      <ChangeList changes={view.changes} disabled={page.saving} onSettle={page.settle} />
    </>
  );
}
