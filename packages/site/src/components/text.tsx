import { createContext, type ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import { classes } from './classes.ts';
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

/** `clamped` for a name among others like it: it stops at three lines, so that they match. */
type TitleProps = TextProps & { clamped?: boolean | undefined };

const titleClass = (clamped: boolean | undefined) =>
  classes('section-title', clamped && 'title-clamp');

export function SectionTitle({ children, clamped }: TitleProps) {
  return <h2 class={titleClass(clamped)}>{children}</h2>;
}

/** True for whatever is under a section's own heading. */
export const InSection = createContext(false);

/** One level below what it sits under, so that no heading level is skipped. */
export function CardTitle({ children, clamped }: TitleProps) {
  const Heading = useContext(InSection) ? 'h3' : 'h2';
  return <Heading class={titleClass(clamped)}>{children}</Heading>;
}

/** Words somebody in the household wrote, shown back in their own hand. Never what the app says. */
export function Note({ children }: TextProps) {
  return <p class="note">{children}</p>;
}

export function Caption({ children }: TextProps) {
  return <p class="caption">{children}</p>;
}
