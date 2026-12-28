import './exact-record.css';

/** The very words of a file, closed until asked for. */
export function ExactRecord({ title, record }: { title: string; record: object }) {
  return (
    <details class="exact-record">
      <summary>{title}</summary>
      {/* Focusable, because it scrolls inside its box. */}
      <pre tabIndex={0}>{JSON.stringify(record, null, 2)}</pre>
    </details>
  );
}
