import type { ComponentChildren } from 'preact';
import { SectionTitle } from './text.tsx';
import './title-row.css';

/** A section's title with the one thing to do about it at the end of the line. */
export function TitleRow({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <div class="title-row">
      <SectionTitle>{title}</SectionTitle>
      {children}
    </div>
  );
}
