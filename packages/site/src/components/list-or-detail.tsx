import type { ComponentChildren } from 'preact';
import { LinkButton } from './button.tsx';
import { ListAndDetail } from './layout.tsx';
import { useDetailFits } from './use-detail-fits.ts';

interface ListOrDetailProps {
  list: ComponentChildren;
  /** What is open, or null while nothing is. */
  detail: ComponentChildren;
  /** Said beside the list while nothing is open. */
  prompt: string;
  back: { href: string; label: string };
}

/** A list with what is open beside it on an iPad, and one or the other on a phone. */
export function ListOrDetail({ list, detail, prompt, back }: ListOrDetailProps) {
  const fits = useDetailFits();
  if (fits) return <ListAndDetail list={list} detail={detail ?? <p>{prompt}</p>} />;
  if (!detail) return <ListAndDetail list={list} />;
  return (
    <ListAndDetail
      list={
        <>
          <LinkButton href={back.href}>{back.label}</LinkButton>
          {detail}
        </>
      }
    />
  );
}
