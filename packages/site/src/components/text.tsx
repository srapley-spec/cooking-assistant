import { createContext, type ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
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

/** True for whatever is under a section's own heading. */
export const InSection = createContext(false);

/** One level below what it sits under, so that no heading level is skipped. */
export function CardTitle({ children }: TextProps) {
  const Heading = useContext(InSection) ? 'h3' : 'h2';
  return <Heading class="section-title">{children}</Heading>;
}

/** Words somebody in the household wrote, shown back in their own hand. Never what the app says. */
export function Note({ children }: TextProps) {
  return <p class="note">{children}</p>;
}

export function Caption({ children }: TextProps) {
  return <p class="caption">{children}</p>;
}
