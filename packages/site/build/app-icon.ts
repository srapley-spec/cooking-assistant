/** Draws the icon: two recipe cards, the front one with a title, three lines and a heart. */
import type { DesignTokens } from './tokens-to-css.ts';

export const APPEARANCES = ['light', 'dark', 'tinted'] as const;
export type Appearance = (typeof APPEARANCES)[number];

type Part = 'ground' | 'card' | 'title' | 'line' | 'heart';

interface Look {
  theme: 'light' | 'dark';
  /** The colour token each part takes. */
  parts: Record<Part, string>;
  /** Tinted icons are handed over in grey, and the system colours them. */
  grey: boolean;
}

const ON_DARK: Record<Part, string> = {
  ground: 'paper',
  card: 'ink',
  title: 'paper',
  line: 'line-strong',
  heart: 'ember',
};

const LOOKS: Record<Appearance, Look> = {
  light: {
    theme: 'light',
    parts: { ground: 'ember', card: 'paper', title: 'ink', line: 'line-strong', heart: 'ember' },
    grey: false,
  },
  dark: { theme: 'dark', parts: ON_DARK, grey: false },
  tinted: { theme: 'dark', parts: ON_DARK, grey: true },
};

/** Apple's canvas. The corners are cut by the system, so the drawing fills the square. */
export const ICON_SIZE = 1024;
const CENTRE = ICON_SIZE / 2;
const CARD = { x: 222, y: 212, width: 580, height: 620, radius: 56 };
const BEHIND = { inset: 10, turn: -9, opacity: 0.72 };
const FRONT_TURN = 4;
const TITLE = { x: 290, y: 296, width: 330, height: 60 };
const LINES = { x: 290, top: 424, gap: 80, height: 34, widths: [444, 444, 290], opacity: 0.45 };
const HEART = { x: 690, y: 726, scale: 1.9 };
const HEART_SHAPE = 'M0 34 C-70 -8 -44 -62 0 -30 C44 -62 70 -8 0 34Z';
/** How bright each of red, green and blue looks (Rec. 709). */
const BRIGHTNESS = [0.2126, 0.7152, 0.0722] as const;

function inGrey(colour: string): string {
  const channels = [1, 3, 5].map((start) => Number.parseInt(colour.slice(start, start + 2), 16));
  const level = Math.round(
    channels.reduce((sum, value, i) => sum + value * (BRIGHTNESS[i] ?? 0), 0),
  );
  return `#${level.toString(16).padStart(2, '0').repeat(3)}`;
}

function palette(tokens: DesignTokens, { theme, parts, grey }: Look): Record<Part, string> {
  const colour = (name: string): string => {
    const value = tokens.color.tokens.find((token) => token.name === name)?.value[theme];
    if (value === undefined) throw new Error(`The design tokens have no colour called ${name}`);
    return grey ? inGrey(value) : value;
  };
  return {
    ground: colour(parts.ground),
    card: colour(parts.card),
    title: colour(parts.title),
    line: colour(parts.line),
    heart: colour(parts.heart),
  };
}

const bar = (x: number, y: number, width: number, height: number, rest: string): string =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${height / 2}" ${rest}/>`;

export function appIcon(tokens: DesignTokens, appearance: Appearance): string {
  const fill = palette(tokens, LOOKS[appearance]);
  const turned = (degrees: number): string => `transform="rotate(${degrees} ${CENTRE} ${CENTRE})"`;
  const card = (inset: number, rest: string): string =>
    `<rect x="${CARD.x + inset}" y="${CARD.y + inset}" width="${CARD.width - 2 * inset}" height="${CARD.height - 2 * inset}" rx="${CARD.radius}" ${rest}/>`;
  const lines = LINES.widths.map((width, index) =>
    bar(
      LINES.x,
      LINES.top + index * LINES.gap,
      width,
      LINES.height,
      `fill="${fill.line}" opacity="${LINES.opacity}"`,
    ),
  );
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ICON_SIZE} ${ICON_SIZE}">`,
    `<rect width="${ICON_SIZE}" height="${ICON_SIZE}" fill="${fill.ground}"/>`,
    card(BEHIND.inset, `fill="${fill.card}" opacity="${BEHIND.opacity}" ${turned(BEHIND.turn)}`),
    `<g ${turned(FRONT_TURN)}>`,
    card(0, `fill="${fill.card}"`),
    bar(TITLE.x, TITLE.y, TITLE.width, TITLE.height, `fill="${fill.title}"`),
    ...lines,
    `<path transform="translate(${HEART.x} ${HEART.y}) scale(${HEART.scale})" d="${HEART_SHAPE}" fill="${fill.heart}"/>`,
    '</g>',
    '</svg>',
    '',
  ].join('\n');
}
