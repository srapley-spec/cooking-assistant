import { Button } from './button.tsx';
import { Card } from './card.tsx';
import './proposal.css';
import { StatusFlag, type Flag } from './status-flag.tsx';
import { Caption, CardTitle, Label } from './text.tsx';

export type ProposalStatus = 'waiting' | 'accepted' | 'rejected' | 'out-of-date';

export interface ProposalView {
  id: string;
  /** What it would change: a dish, a menu, a step. */
  title: string;
  /** Null when it adds something new. */
  before: string | null;
  /** Null when it takes something away. */
  after: string | null;
  reason: string;
  /** What to look at before saying yes. */
  cautions: string[];
  /** Whose words these are, when it is something a person said. */
  saidBy: string | null;
  /** Where it was asked for. */
  from: 'app' | 'voice';
  status: ProposalStatus;
  /** Made up, because no model is connected. It can only be turned down. */
  example: boolean;
}

interface Decisions {
  /** Left out where the changes are saved together. */
  accept?: ((id: string) => void) | undefined;
  reject: (id: string) => void;
  saving: boolean;
}

const FLAGS: Record<ProposalStatus, Flag> = {
  waiting: { tone: 'planned', text: 'Waiting for you' },
  accepted: { tone: 'done', text: 'Accepted' },
  rejected: { tone: 'neutral', text: 'Rejected, nothing changed' },
  'out-of-date': { tone: 'unconfirmed', text: 'Changed since this was proposed. Ask again' },
};

const CAME_FROM: Record<ProposalView['from'], string> = {
  app: 'Asked for in this app',
  voice: 'From a conversation by voice',
};

function Proposal({ proposal, on }: { proposal: ProposalView; on: Decisions }) {
  const { accept } = on;
  const { id, title, before, after, reason, cautions, saidBy, from, status, example } = proposal;
  return (
    <li class="proposal">
      <CardTitle>{title}</CardTitle>
      {before !== null && (
        <p class="proposal__before">
          <span class="visually-hidden">Before: </span>
          <del>{before}</del>
        </p>
      )}
      {saidBy !== null && <p>{`${saidBy} said:`}</p>}
      <p class="proposal__after">
        <span class="visually-hidden">After: </span>
        {after ?? 'Removed'}
      </p>
      <Caption>{`Why: ${reason}`}</Caption>
      {status === 'waiting' && cautions.map((caution) => <p key={caution}>{caution}</p>)}
      <Caption>{CAME_FROM[from]}</Caption>
      <div>
        <StatusFlag {...FLAGS[status]} />
      </div>
      {example && status === 'waiting' && (
        <Caption>This is an example, so it cannot be accepted.</Caption>
      )}
      {status === 'waiting' && (
        <div class="proposal__decide">
          {accept && (
            <Button
              label={`Accept: ${title}`}
              disabled={on.saving || example}
              onPress={() => accept(id)}
            >
              Accept
            </Button>
          )}
          <Button label={`Reject: ${title}`} disabled={on.saving} onPress={() => on.reject(id)}>
            Reject
          </Button>
        </div>
      )}
    </li>
  );
}

const areWaiting = (proposals: ProposalView[]) =>
  proposals.filter(({ status }) => status === 'waiting');

function SaveTogether({
  proposals,
  saving,
  onSave,
}: {
  proposals: ProposalView[];
  saving: boolean;
  onSave: () => void;
}) {
  const waiting = areWaiting(proposals);
  if (waiting.length === 0) return null;
  return (
    <Button
      kind="primary"
      disabled={saving || waiting.some(({ example }) => example)}
      onPress={onSave}
    >
      {waiting.length === 1 ? 'Save this change' : `Save these ${waiting.length} changes`}
    </Button>
  );
}

function toReview(proposals: ProposalView[]): string {
  const waiting = areWaiting(proposals).length;
  if (waiting === 0) return 'All reviewed';
  return waiting === 1 ? '1 change to review' : `${waiting} changes to review`;
}

interface ProposalListProps extends Decisions {
  proposals: ProposalView[];
  /** What to say while there are none. */
  empty: string;
  /** Given where the changes belong together: one button saves all that were not rejected. */
  acceptAll?: (() => void) | undefined;
}

/** What the assistant would change, as before and after. Nothing changes until it is accepted. */
export function ProposalList({ proposals, empty, acceptAll, ...on }: ProposalListProps) {
  if (proposals.length === 0) {
    return (
      <Card tone="sunken">
        <p>{empty}</p>
      </Card>
    );
  }
  return (
    <Card tone="planned">
      <Label>{`From your assistant · ${toReview(proposals)}`}</Label>
      <ul class="proposals">
        {proposals.map((proposal) => (
          <Proposal key={proposal.id} proposal={proposal} on={on} />
        ))}
      </ul>
      {acceptAll && <SaveTogether proposals={proposals} saving={on.saving} onSave={acceptAll} />}
      <p>
        {acceptAll ? 'Nothing changes until you save.' : 'Nothing changes until you accept it.'}
      </p>
    </Card>
  );
}
