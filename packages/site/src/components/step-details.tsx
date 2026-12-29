import type { ComponentChildren } from 'preact';
import { TagRow } from './status-flag.tsx';
import './step-details.css';
import { Label } from './text.tsx';

export interface StepDetailsView {
  /** The dish the step belongs to. */
  dish: string | null;
  /** What to have ready, one line each. */
  needs: string[];
  method: string[];
  /** How long, how hot, and what to look for. */
  facts?: string[];
  /** What to do when it ends. */
  then?: string;
}

/** What a step needs and how to do it, with whatever can be done about it below. */
export function StepDetails({
  dish,
  needs,
  method,
  facts = [],
  then,
  children,
}: StepDetailsView & { children?: ComponentChildren }) {
  return (
    <div class="step-details">
      {dish && <Label>{dish}</Label>}
      <TagRow tags={facts} />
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
      {then !== undefined && <p>{`When it’s done: ${then}`}</p>}
      {children && <div class="step-details__actions">{children}</div>}
    </div>
  );
}
