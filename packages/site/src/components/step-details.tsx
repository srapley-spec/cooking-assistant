import type { ComponentChildren } from 'preact';
import './step-details.css';
import { Label } from './text.tsx';

export interface StepDetailsView {
  /** The dish the step belongs to. */
  dish: string | null;
  /** What to have ready, one line each. */
  needs: string[];
  method: string[];
}

/** What a step needs and how to do it, with whatever can be done about it below. */
export function StepDetails({
  dish,
  needs,
  method,
  children,
}: StepDetailsView & { children?: ComponentChildren }) {
  return (
    <div class="step-details">
      {dish && <Label>{dish}</Label>}
      {needs.length > 0 && (
        <div class="step-details__needs">
          <Label>You need</Label>
          <ul>
            {needs.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {method.length > 0 && (
        <ol class="step-details__method">
          {method.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      )}
      {children && <div class="step-details__actions">{children}</div>}
    </div>
  );
}
