import type { Plugin } from 'vite';

/** Puts the configured name into the page, so it is written down once. */
export function siteName(name: string): Plugin {
  return {
    name: 'site-name',
    transformIndexHtml: (html) => html.replaceAll('%SITE_NAME%', name),
  };
}
