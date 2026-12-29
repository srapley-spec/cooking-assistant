import './exact-record.css';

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
    <details class="exact-record" open={open}>
      <summary>{title}</summary>
      {/* Focusable, because it scrolls inside its box. */}
      <pre tabIndex={0}>{JSON.stringify(record, null, 2)}</pre>
    </details>
  );
}
