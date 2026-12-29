import { LinkButton } from './button.tsx';
import { Card } from './card.tsx';
import { Label, SectionTitle } from './text.tsx';

export interface ActionCardProps {
  label: string;
  title: string;
  detail: string;
  action: { text: string; href: string };
  /** The one thing in progress. Other cards with an action are quieter. */
  now?: boolean;
}

/** One thing and the one thing to do about it: a cook to carry on with, a meal that is planned. */
export function ActionCard({ label, title, detail, action, now }: ActionCardProps) {
  return (
    <Card tone={now ? 'now' : 'accent'} label={label}>
      <Label tone={now ? 'ember' : 'muted'}>{label}</Label>
      <SectionTitle>{title}</SectionTitle>
      <p>{detail}</p>
      <LinkButton kind={now ? 'primary' : 'secondary'} href={action.href}>
        {action.text}
      </LinkButton>
    </Card>
  );
}
