import './job-heading.css';

/** What the steps from here on are for, above the first of them. */
export function JobHeading({ text }: { text: string | undefined }) {
  return text === undefined ? null : <h3 class="job-heading">{text}</h3>;
}
