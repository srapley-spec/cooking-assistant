import './status-flag.css';

export type FlagTone =
  'done' | 'planned' | 'now' | 'neutral' | 'unconfirmed' | 'safety' | 'footnote';

export interface Flag {
  tone: FlagTone;
  text: string;
}

/** Colour is never the only signal, so each tone also has a mark in front of the word. */
const MARKS: Record<FlagTone, string> = {
  done: '✓ ',
  planned: '~ ',
  now: '',
  neutral: '',
  unconfirmed: '! ',
  safety: '! ',
  footnote: '* ',
};

export function StatusFlag({ tone, text }: Flag) {
  return (
    <span class={`flag flag--${tone}`}>
      {MARKS[tone]}
      {text}
    </span>
  );
}

/** A plain fact in a small box: the equipment a step uses, how many a recipe serves. */
export function Tag({ text }: { text: string }) {
  return <span class="flag flag--neutral">{text}</span>;
}

export function TagRow({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null;
  return (
    <ul class="tag-row">
      {tags.map((tag) => (
        <li key={tag}>
          <Tag text={tag} />
        </li>
      ))}
    </ul>
  );
}
