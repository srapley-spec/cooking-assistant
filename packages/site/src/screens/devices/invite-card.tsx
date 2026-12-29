import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Choices, type Option } from '../../components/choices.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import { formatClock, formatDay } from '../../format/time.ts';
import { spaced } from '../../session/invite-number.ts';
import type { Inviting, Made } from '../../session/use-inviting.ts';
import './invite-card.css';

interface InviteCardProps {
  inviting: Inviting;
  invitees: Option[];
  disabled: boolean;
}

function PassOn({ made, inviting, disabled }: { made: Made } & Omit<InviteCardProps, 'invitees'>) {
  const until = formatClock(made.expiresAt);
  if (made.kind === 'number') {
    return (
      <div role="status">
        <p class="invite__number">{spaced(made.secret)}</p>
        <Caption>{`On the other device open Sign in and type this. It works once, until ${until}.`}</Caption>
      </div>
    );
  }
  return (
    <>
      <Button kind="primary" disabled={disabled} onPress={inviting.send}>
        Send the link
      </Button>
      <Caption>
        {inviting.copied
          ? 'Copied. Paste it into a message.'
          : `On an iPhone or iPad, install the app before opening it. It works once, until ${until} on ${formatDay(made.expiresAt)}. Send it only to them.`}
      </Caption>
    </>
  );
}

/** Lets somebody in without telling them the household code. */
export function InviteCard({ inviting, invitees, disabled }: InviteCardProps) {
  const { person, made, invite } = inviting;
  const cannot = disabled || person === null;
  return (
    <Card label="Let someone in">
      <SectionTitle>Let someone in</SectionTitle>
      <Choices
        label="Whose device is it?"
        options={invitees}
        selected={person}
        onSelect={inviting.choose}
      />
      <Button disabled={cannot} onPress={() => invite('link')}>
        Make a link to send
      </Button>
      <Button disabled={cannot} onPress={() => invite('number')}>
        Get a number to type on it
      </Button>
      {made && <PassOn made={made} inviting={inviting} disabled={disabled} />}
    </Card>
  );
}
