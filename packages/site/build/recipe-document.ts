import type { RenderedRecipe } from '../src/recipe-page/render.tsx';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"]/g, (character) => ESCAPES[character] ?? character);

/** `body` is already HTML and `markup` already safe for a script element: see `renderRecipe`. */
export function recipeDocument(
  { title, body, markup }: Omit<RenderedRecipe, 'text'>,
  siteName: string,
  { stylesheets, script }: { stylesheets: string[]; script: string },
): string {
  return `<!doctype html>
<html lang="en-GB">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="color-scheme" content="light dark" />
    <title>${escapeHtml(`${title} · ${siteName}`)}</title>
${stylesheets.map((href) => `    <link rel="stylesheet" href="${escapeHtml(href)}" />`).join('\n')}
    <script type="application/ld+json">${markup}</script>
  </head>
  <body>${body}<script type="module" src="${escapeHtml(script)}"></script></body>
</html>
`;
}
