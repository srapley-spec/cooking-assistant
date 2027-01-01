import './exact-record.css';
import { Folded } from './folded.tsx';

/** The very words of a file. It can be folded away. */
export function ExactRecord({
  title,
  record,
  open,
}: {
  title: string;
  record: object;
  open: boolean;
}) {
  return (
    <Folded title={title} open={open}>
      {/* Focusable, because it scrolls inside its box. */}
      <pre class="exact-record" tabIndex={0}>
        {JSON.stringify(record, null, 2)}
      </pre>
    </Folded>
  );
}
