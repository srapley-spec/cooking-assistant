import './counted-title.css';
import { Caption } from './text.tsx';

/** The small heading of a group in a list, with a word about it at the end. */
export function CountedTitle({ title, hint }: { title: string; hint: string }) {
  return (
    <div class="counted-title">
      <h2>{title}</h2>
      {hint && <Caption>{hint}</Caption>}
    </div>
  );
}
