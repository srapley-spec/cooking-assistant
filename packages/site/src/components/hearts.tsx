import type { Me } from '../session/me.ts';
import { Avatar } from './avatar.tsx';
import './hearts.css';
import { Label } from './text.tsx';

export interface HeartView extends Pick<Me, 'face' | 'initial'> {
  /** The person's id. */
  by: string;
  name: string;
  on: boolean;
}

interface HeartsProps {
  /** What is loved, for a screen reader. */
  of: string;
  hearts: HeartView[];
  toggle: (by: string, on: boolean) => void;
  disabled: boolean;
}

/**
 * One heart for each person, on their picture. It is filled in, and the picture is in colour, once
 * they love it. A favourite is something with a heart; there are no ratings.
 */
export function Hearts({ of, hearts, toggle, disabled }: HeartsProps) {
  return (
    <div class="hearts" role="group" aria-label={`Hearts for ${of}`}>
      <Label>Who loves it?</Label>
      <div class="hearts__row">
        {hearts.map(({ by, name, face, initial, on }) => (
          <button
            key={by}
            type="button"
            class="heart"
            aria-pressed={on}
            aria-label={`${name} loves it`}
            title={name}
            // Not `disabled`, which would take the keyboard's place away while it saves.
            aria-disabled={disabled}
            onClick={() => disabled || toggle(by, !on)}
          >
            <Avatar me={{ face, initial }} large />
            <svg class="heart__shape" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 20.5 4.2 12.9a4.9 4.9 0 0 1 0-7 5 5 0 0 1 7 0l.8.8.8-.8a5 5 0 0 1 7 0 4.9 4.9 0 0 1 0 7Z" />
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}
