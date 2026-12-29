import { Card } from './card.tsx';
import './messages.css';
import { Label } from './text.tsx';

interface MessagesProps {
  title: string;
  tone: 'plain' | 'sunken' | 'planned' | 'safety';
  lines: string[];
}

/** Several things to read before going on. Nothing is drawn when there are none. */
export function Messages({ title, tone, lines }: MessagesProps) {
  if (lines.length === 0) return null;
  return (
    <Card tone={tone}>
      <Label tone={tone === 'safety' ? 'safety' : 'muted'}>{title}</Label>
      <ul class="messages">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Card>
  );
}
