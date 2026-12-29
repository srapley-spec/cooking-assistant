/** Where the site's icon is served, and how a page points at it. Every page uses these. */

export const ICON_FILES = { drawing: 'icon.svg', touch: 'apple-touch-icon.png' } as const;

export type IconLink = Record<'rel' | 'href', string> & { type?: string };

/** The drawing for a browser's tab; the picture for a home screen, which takes no drawing. */
export const ICON_LINKS: IconLink[] = [
  { rel: 'icon', type: 'image/svg+xml', href: `/${ICON_FILES.drawing}` },
  { rel: 'apple-touch-icon', href: `/${ICON_FILES.touch}` },
];
