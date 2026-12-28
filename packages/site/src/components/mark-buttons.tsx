import type { Mark } from '@cooking-assistant/core';
import type { ComponentChildren } from 'preact';
import { Button } from './button.tsx';

interface MarkButtonsProps {
  /** Done or skipped already, so all that is left is to take that back. */
  finished: boolean;
  disabled?: boolean;
  onMark: (mark: Mark | 'undo') => void;
  /** Anything else that can be done about a step that is not finished. */
  children?: ComponentChildren;
}

/** Says a step is done or skipped, before the cook or during it. */
export function MarkButtons({ finished, disabled, onMark, children }: MarkButtonsProps) {
  if (finished) {
    return (
      <Button cook disabled={disabled} onPress={() => onMark('undo')}>
        Not done after all
      </Button>
    );
  }
  return (
    <>
      <Button kind="primary" cook disabled={disabled} onPress={() => onMark('done')}>
        Mark as done
      </Button>
      {children}
      <Button cook disabled={disabled} onPress={() => onMark('skipped')}>
        Skip
      </Button>
    </>
  );
}
