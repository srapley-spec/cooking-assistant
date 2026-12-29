import type { ComponentChildren } from 'preact';
import './cooked-box.css';
import { CookedIcon, cookedText } from './cooked-mark.tsx';
import { Caption } from './text.tsx';

interface CookedBoxProps {
  cooked: boolean;
  /** The assistant wrote it, rather than reading it somewhere. */
  madeUp: boolean;
  /** What has just been done about it. */
  news?: string | undefined;
  /** A button to change it, for somebody signed in. */
  children?: ComponentChildren;
}

const MADE_UP = 'Claude made this up.';
const AHEAD = 'One to look forward to.';

/** Where whether it has been cooked is not known, or not for everybody to see. */
export const MadeUp = () => <Caption>{MADE_UP}</Caption>;

/** The same two looks as the mark in a list, at full width under a recipe's name. */
export function CookedBox({ cooked, madeUp, news, children }: CookedBoxProps) {
  return (
    <div class={`cooked-box cooked-box--${cooked ? 'yes' : 'no'}`}>
      <div class="cooked-box__text">
        <p class="cooked-box__state">
          <CookedIcon cooked={cooked} />
          {cookedText(cooked)}
        </p>
        {!cooked && <Caption>{madeUp ? `${MADE_UP} ${AHEAD}` : AHEAD}</Caption>}
        <div role="status">{news && <Caption>{news}</Caption>}</div>
      </div>
      {children}
    </div>
  );
}
