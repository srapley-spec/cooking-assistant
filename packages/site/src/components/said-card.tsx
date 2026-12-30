import { Card } from './card.tsx';
import { StatusFlag, type FlagTone } from './status-flag.tsx';
import { Caption, Label, Note } from './text.tsx';

export interface SaidCardProps {
  tone: FlagTone;
  verdict: string;
  about: string;
  text: string;
  by: string;
}

/** Something a person said about a meal, already saved. */
export function SaidCard({ tone, verdict, about, text, by }: SaidCardProps) {
  return (
    <Card>
      <Label>{about}</Label>
      <Note>{text}</Note>
      <div>
        <StatusFlag tone={tone} text={verdict} />
      </div>
      <Caption>{by}</Caption>
    </Card>
  );
}
