import './segments.css';

interface SegmentsProps {
  label: string;
  segments: { id: string; label: string; href: string }[];
  current: string;
}

/** Two or three views of one screen, each with an address of its own. */
export function Segments({ label, segments, current }: SegmentsProps) {
  return (
    <nav class="segments" aria-label={label}>
      {segments.map(({ id, label: name, href }) => (
        <a key={id} href={href} aria-current={id === current ? 'page' : undefined}>
          {name}
        </a>
      ))}
    </nav>
  );
}
