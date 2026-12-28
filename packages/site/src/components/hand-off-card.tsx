import { Button } from './button.tsx';
import { Card } from './card.tsx';
import './hand-off-card.css';
import { Caption, CardTitle, Label } from './text.tsx';

export interface VoiceAssistant {
  id: string;
  name: string;
}

export interface HandOffCardProps {
  title: string;
  /** What the assistant can already see. */
  has: string;
  /** Where the person is when they return, and what they will find there. */
  comesBackTo: string;
  /** The words to begin with. Shown, because an assistant may not accept them from a link. */
  say: string;
  assistants: readonly VoiceAssistant[];
  open: (assistant: VoiceAssistant) => void;
  /** Set once one has been opened. */
  away: VoiceAssistant | null;
  back: () => void;
  problem: string | null;
}

function Away({
  away,
  say,
  back,
}: { away: VoiceAssistant } & Pick<HandOffCardProps, 'say' | 'back'>) {
  return (
    <>
      <Label>{`Now in ${away.name}`}</Label>
      <p>If your words are not already there, start with:</p>
      <p class="hand-off__say">{say}</p>
      <Button kind="primary" onPress={back}>
        I’m back
      </Button>
    </>
  );
}

function Choose({ assistants, open, say }: Pick<HandOffCardProps, 'assistants' | 'open' | 'say'>) {
  return (
    <>
      <Caption>{`Starts with: “${say}”`}</Caption>
      <div class="hand-off__choose">
        {assistants.map((assistant) => (
          <Button key={assistant.id} onPress={() => open(assistant)}>
            {`Open ${assistant.name}`}
          </Button>
        ))}
      </div>
    </>
  );
}

/** The one way out to a voice assistant. It always says what goes with you and what you return to. */
export function HandOffCard(props: HandOffCardProps) {
  const { title, has, comesBackTo, away, problem } = props;
  return (
    <Card tone="dark" label={title}>
      <Label>Hand-off · leaves this app</Label>
      <CardTitle>{title}</CardTitle>
      <p>
        <strong>It already has:</strong> {has}
      </p>
      <p>
        <strong>You come back to:</strong> {comesBackTo}
      </p>
      {away ? <Away {...props} away={away} /> : <Choose {...props} />}
      <div role="status">{problem && <p>{problem}</p>}</div>
    </Card>
  );
}
