import type { WorkInHand as Work } from '../assistant/use-work.ts';
import { Button } from './button.tsx';
import { Card } from './card.tsx';
import { Section } from './layout.tsx';
import { CardTitle, Caption, SectionTitle } from './text.tsx';

/**
 * What is being made in the background, and what could not be made. Nothing is drawn when there
 * is neither, which is most of the time.
 */
export function WorkInHand({ work: { working, failed } }: { work: Work }) {
  if (working.length + failed.length === 0) return null;
  return (
    <Section>
      <SectionTitle>Being made now</SectionTitle>
      {working.map(({ id, title, detail }) => (
        <Card key={id} tone="now">
          <CardTitle>{title}</CardTitle>
          <p>{detail}. It will appear below when it is ready. You do not have to wait here.</p>
        </Card>
      ))}
      {failed.map(({ id, title, detail, dismiss }) => (
        <Card key={id} tone="planned">
          <CardTitle>{title}</CardTitle>
          <p>{detail}</p>
          <Button onPress={dismiss}>Dismiss</Button>
          <Caption>Nothing was saved. Ask for it again if you still want it.</Caption>
        </Card>
      ))}
    </Section>
  );
}
