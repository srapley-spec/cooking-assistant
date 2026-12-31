import './amounts.css';

/** How much of each thing a step takes. All spans, because a row that is a button holds it too. */
export function Amounts({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <span class="amounts">
      {lines.map((line) => (
        <span key={line}>{line}</span>
      ))}
    </span>
  );
}
