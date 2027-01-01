import type { ComponentChildren } from 'preact';
import { Card } from './card.tsx';
import './oven-line.css';
import { StatusFlag, type Flag } from './status-flag.tsx';
import { Label } from './text.tsx';

export interface OvenLineView {
  id: string;
  name: string;
  /** What the oven says it is doing, in words. */
  reported: string;
  /** Set when the step needs something else. */
  wanted: string | null;
  flag: Flag | null;
}

type OvenLineProps = OvenLineView & { children?: ComponentChildren };

function OvenLine({ name, reported, wanted, flag, children }: OvenLineProps) {
  return (
    <li class="row oven">
      <p class="oven__line">
        <span class="oven__name">{name}</span>
        <span>{reported}</span>
      </p>
      {wanted && <p>{wanted}</p>}
      {flag && <StatusFlag {...flag} />}
      {children}
    </li>
  );
}

interface OvenLinesProps {
  ovens: OvenLineView[];
  /** What goes under an oven, such as a way to set it. */
  under?: (oven: string) => ComponentChildren;
}

/** What each oven reports, against what the step needs. */
export function OvenLines({ ovens, under }: OvenLinesProps) {
  if (ovens.length === 0) return null;
  return (
    <Card>
      <Label>Ovens</Label>
      <ul>
        {ovens.map((oven) => (
          <OvenLine key={oven.id} {...oven}>
            {under?.(oven.id)}
          </OvenLine>
        ))}
      </ul>
    </Card>
  );
}
