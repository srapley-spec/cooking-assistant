import type { ComponentChildren } from 'preact';
import type { FoundPicture } from '../catalogue/catalogue.ts';
import { Caption } from './text.tsx';

const Away = ({ href, children }: { href: string; children: ComponentChildren }) => (
  <a href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

/** Under a picture that is not the household's: that it is not, who took it, and on what terms. */
export function PictureCredit({ found }: { found: FoundPicture }) {
  const { title, author, licence, licenceUrl, source } = found;
  return (
    <Caption>
      Not our photo: <Away href={source}>{title ?? 'a picture'}</Away> by {author},{' '}
      {licenceUrl ? <Away href={licenceUrl}>{licence}</Away> : licence}. Cropped.
    </Caption>
  );
}
