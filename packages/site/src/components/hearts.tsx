import { inWords } from '../format/words.ts';
import type { Me } from '../session/me.ts';
import { Avatar } from './avatar.tsx';
import './hearts.css';
import { Label } from './text.tsx';

export interface Lover extends Pick<Me, 'face' | 'initial'> {
  /** The person's id. */
  by: string;
  name: string;
}

export interface HeartView extends Lover {
  on: boolean;
}

function HeartShape() {
  return (
    <svg class="heart__shape" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 20.5 4.2 12.9a4.9 4.9 0 0 1 0-7 5 5 0 0 1 7 0l.8.8.8-.8a5 5 0 0 1 7 0 4.9 4.9 0 0 1 0 7Z" />
    </svg>
  );
}

interface HeartsProps {
  /** What is loved, for a screen reader. */
  of: string;
  hearts: HeartView[];
  toggle: (by: string, on: boolean) => void;
  disabled: boolean;
}

/**
 * One heart for each person, on their picture. It is filled in, with a ring round the picture, once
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
            <HeartShape />
          </button>
        ))}
      </div>
    </div>
  );
}

/** The pictures of those who love something, to look at and not to tap. Nothing when nobody does. */
export function Lovers({ lovers }: { lovers: Lover[] }) {
  if (lovers.length === 0) return null;
  return (
    <span class="lovers">
      <span class="visually-hidden">{` Loved by ${inWords(lovers.map(({ name }) => name))} `}</span>
      <HeartShape />
      {lovers.map(({ by, face, initial }) => (
        <Avatar key={by} me={{ face, initial }} />
      ))}
    </span>
  );
}
