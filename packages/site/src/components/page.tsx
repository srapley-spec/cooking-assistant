import type { ComponentChildren } from 'preact';
import './page.css';

interface PageProps {
  title: string;
  children: ComponentChildren;
}

/** The frame every screen sits in: its margins and its one title. */
export function Page({ title, children }: PageProps) {
  return (
    <main class="page">
      <h1 class="page__title">{title}</h1>
      {children}
    </main>
  );
}
