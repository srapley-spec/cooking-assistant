/** Draws the icon: three cartoon heads together above a pot with its lid on and a heart on it. */
import type { Face } from '@cooking-assistant/core';
import { drawHead, type Head, type Paint } from './icon-heads.ts';
import type { DesignTokens } from './tokens-to-css.ts';

export const APPEARANCES = ['light', 'dark', 'tinted'] as const;
export type Appearance = (typeof APPEARANCES)[number];

interface Look {
  theme: 'light' | 'dark';
  /** Tinted icons are handed over in grey, and the system colours them. */
  grey: boolean;
  /** A thin light edge round each head, so dark hair does not fade into a dark ground. */
  edged: boolean;
}

const LOOKS: Record<Appearance, Look> = {
  light: { theme: 'light', grey: false, edged: false },
  dark: { theme: 'dark', grey: false, edged: true },
  tinted: { theme: 'dark', grey: true, edged: true },
};

/**
 * The colour token each part takes. The heart is cut out of the pot, so it is the ground's. The icon
 * has tokens of its own, so the look of the screens can change without redrawing it.
 */
const PARTS = { ground: 'icon-ground', pot: 'icon-pot' } as const;
/** Faces are drawn on skin, which is light in every appearance. */
export const INK = { token: 'icon-ink', theme: 'light' } as const;

/** Apple's canvas. The corners are cut by the system, so the drawing fills the square. */
export const ICON_SIZE = 1024;
/** Back to front: two behind, the small one in front and lower. All are clear of the pot, and its lid is on. */
const PEOPLE: [Face, Head][] = [
  ['tousled', { x: 222, y: 306, radius: 165 }],
  ['wavy', { x: 778, y: 300, radius: 158 }],
  ['hooded', { x: 506, y: 512, radius: 182 }],
];
const POT = { x: 367, y: 836, width: 290, height: 142 };
const LID = { overhang: 22, height: 32, gap: 10, knob: 46 };
const HEART = { x: 512, y: 906, scale: 1.2 };
const EDGE = { id: 'edge', token: INK.token, width: 9 } as const;
const HEART_SHAPE = 'M0 34 C-70 -8 -44 -62 0 -30 C44 -62 70 -8 0 34Z';
/** How bright each of red, green and blue looks (Rec. 709). */
const BRIGHTNESS = [0.2126, 0.7152, 0.0722] as const;

function inGrey(colour: string): string {
  const channels = [1, 3, 5].map((start) => Number.parseInt(colour.slice(start, start + 2), 16));
  const level = Math.round(
    channels.reduce((sum, value, index) => sum + value * (BRIGHTNESS[index] ?? 0), 0),
  );
  return `#${level.toString(16).padStart(2, '0').repeat(3)}`;
}

export function tokenColour(tokens: DesignTokens, name: string, theme: Look['theme']): string {
  const value = tokens.color.tokens.find((token) => token.name === name)?.value[theme];
  if (value === undefined) throw new Error(`The design tokens have no colour called ${name}`);
  return value;
}

/** Grows the shape of whatever it is put on, in one colour, and draws the thing itself on top. */
function edge(colour: string): string {
  return [
    `<filter id="${EDGE.id}" x="-20%" y="-20%" width="140%" height="140%">`,
    `<feMorphology in="SourceAlpha" operator="dilate" radius="${EDGE.width}"/>`,
    `<feComposite in2="SourceAlpha" operator="out" result="grown"/>`,
    `<feFlood flood-color="${colour}"/>`,
    `<feComposite in2="grown" operator="in"/>`,
    `<feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>`,
    '</filter>',
  ].join('');
}

/** A pot with its lid on: two handles, the body, the lid and its knob. */
function pot(fill: string): string {
  const { x, y, width, height } = POT;
  const corner = height * 0.42;
  const handle = height * 0.17;
  const lidTop = y - LID.gap - LID.height;
  return [
    `<rect x="${x - width * 0.16}" y="${y + height * 0.16}" width="${width * 1.32}" height="${handle}" rx="${handle / 2}" fill="${fill}"/>`,
    `<path d="M${x} ${y} H${x + width} V${y + height - corner} a${corner} ${corner} 0 0 1 ${-corner} ${corner} H${x + corner} a${corner} ${corner} 0 0 1 ${-corner} ${-corner}Z" fill="${fill}"/>`,
    `<rect x="${x - LID.overhang}" y="${lidTop}" width="${width + 2 * LID.overhang}" height="${LID.height}" rx="${LID.height / 2}" fill="${fill}"/>`,
    `<rect x="${x + (width - LID.knob) / 2}" y="${lidTop - LID.knob * 0.6}" width="${LID.knob}" height="${LID.knob}" rx="${LID.knob * 0.36}" fill="${fill}"/>`,
  ].join('\n');
}

export function appIcon(tokens: DesignTokens, appearance: Appearance): string {
  const { theme, grey, edged } = LOOKS[appearance];
  const shown = (colour: string): string => (grey ? inGrey(colour) : colour);
  const paint: Paint = Object.assign(shown, {
    ink: shown(tokenColour(tokens, INK.token, INK.theme)),
  });
  const ground = paint(tokenColour(tokens, PARTS.ground, theme));
  const person = ([kind, head]: [Face, Head]): string => {
    const drawn = drawHead(kind, head, paint);
    return edged ? `<g filter="url(#${EDGE.id})">${drawn}</g>` : drawn;
  };
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ICON_SIZE} ${ICON_SIZE}">`,
    `<rect width="${ICON_SIZE}" height="${ICON_SIZE}" fill="${ground}"/>`,
    ...(edged ? [edge(paint(tokenColour(tokens, EDGE.token, theme)))] : []),
    ...PEOPLE.map(person),
    pot(paint(tokenColour(tokens, PARTS.pot, theme))),
    `<path transform="translate(${HEART.x} ${HEART.y}) scale(${HEART.scale})" d="${HEART_SHAPE}" fill="${ground}"/>`,
    '</svg>',
    '',
  ].join('\n');
}
