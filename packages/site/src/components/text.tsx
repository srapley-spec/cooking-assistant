import type { ComponentChildren } from 'preact';
import './text.css';

interface TextProps {
  children: ComponentChildren;
}

/** The small capitals line above a title. Written in sentence case; the style sets the capitals. */
export function Label({
  children,
  tone = 'muted',
}: TextProps & { tone?: 'muted' | 'ember' | 'safety' }) {
  return <p class={`label label--${tone}`}>{children}</p>;
}

export function SectionTitle({ children }: TextProps) {
  return <h2 class="section-title">{children}</h2>;
}

export function CardTitle({ children }: TextProps) {
  return <h3 class="section-title">{children}</h3>;
}

export function Caption({ children }: TextProps) {
  return <p class="caption">{children}</p>;
}
