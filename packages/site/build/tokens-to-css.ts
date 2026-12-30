/** Turns docs/design-system/tokens.json into CSS variables. */

type Theme = 'light' | 'dark';

interface NamedValue {
  name: string;
  value: string;
}

interface TypeStyle {
  name: string;
  fontSize: string;
  lineHeight: string;
  fontWeight: number;
}

export interface DesignTokens {
  color: { tokens: { name: string; value: Record<Theme, string> }[] };
  type: {
    families: Record<string, string>;
    groups: { family: string; styles: TypeStyle[] }[];
  };
  spacing: { tokens: NamedValue[] };
  radius: { tokens: NamedValue[] };
  /** Shadows are the same in both themes: on a dark ground they are simply not seen. */
  shadow?: { tokens: NamedValue[] };
}

const ROOT_FONT_SIZE = 16;

/** Type is sized in rem so it follows the reader's own text size. */
function rem(px: string): string {
  return `${Number.parseFloat(px) / ROOT_FONT_SIZE}rem`;
}

function colours(tokens: DesignTokens, theme: Theme): string[] {
  return tokens.color.tokens.map(({ name, value }) => `--color-${name}: ${value[theme]};`);
}

function typeStyles(tokens: DesignTokens): string[] {
  const families = Object.entries(tokens.type.families).map(
    ([name, stack]) => `--family-${name}: ${stack};`,
  );
  const styles = tokens.type.groups.flatMap(({ family, styles }) =>
    styles.map(
      ({ name, fontSize, lineHeight, fontWeight }) =>
        `--type-${name}: ${fontWeight} ${rem(fontSize)}/${rem(lineHeight)} var(--family-${family});`,
    ),
  );
  return [...families, ...styles];
}

function lengths(tokens: DesignTokens): string[] {
  const shadows = tokens.shadow?.tokens ?? [];
  return [...tokens.spacing.tokens, ...tokens.radius.tokens, ...shadows].map(
    ({ name, value }) => `--${name}: ${value};`,
  );
}

function rule(selector: string, declarations: string[]): string {
  return `${selector} {\n  ${declarations.join('\n  ')}\n}`;
}

export function tokensToCss(tokens: DesignTokens): string {
  const base = [...colours(tokens, 'light'), ...typeStyles(tokens), ...lengths(tokens)];
  return [
    rule(':root', base),
    `@media (prefers-color-scheme: dark) {\n${rule(':root', colours(tokens, 'dark'))}\n}`,
    '',
  ].join('\n');
}
