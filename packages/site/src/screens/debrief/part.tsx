import { createContext, type ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import { Folded } from '../../components/folded.tsx';
import { Section } from '../../components/layout.tsx';
import { SectionTitle } from '../../components/text.tsx';
import { count } from '../../format/words.ts';

/**
 * True once the cook is saved. Nothing on its page is needed then, so each part is one row to
 * open. While a cook is still going, the parts stay open, because that page is there to be used.
 */
export const PartsFolded = createContext(false);

/** "2 photos", and nothing at all where there are none. */
export const holding = (n: number, one: string, many?: string): string | undefined =>
  n > 0 ? count(n, one, many) : undefined;

interface PartProps {
  title: string;
  /** What the row holds, said beside its title so it need not be opened to find out. */
  holds?: string | undefined;
  /** Opens by itself: something in it was asked for and is waiting for an answer. */
  waiting?: boolean | undefined;
  children: ComponentChildren;
}

/** One part of the page about a meal: a section while cooking, a row to open once it is saved. */
export function Part({ title, holds, waiting, children }: PartProps) {
  if (useContext(PartsFolded)) {
    return (
      <Folded title={title} note={holds} open={waiting}>
        {children}
      </Folded>
    );
  }
  return (
    <Section>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </Section>
  );
}
