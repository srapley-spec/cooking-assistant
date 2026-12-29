/** The three cartoon heads in the icon. Each is drawn round its own centre, in units of its radius. */

import type { Face } from '@cooking-assistant/core';

/** Colours only the icon uses: skin, hair and cloth are not part of the design tokens. */
export const HEAD_COLOURS = {
  skin: ['#F1C7A6', '#F4D0B4', '#F7D9C4'],
  blush: ['#E9A98C', '#EBA58F', '#F0A9A0'],
  hair: ['#6B4A2F', '#3E2A22', '#C79A6B'],
  frames: '#8A4F1C',
  eyes: '#2F4A6B',
  hood: '#EEDDBD',
  hoodShade: '#D8C09A',
} as const;

export interface Head {
  x: number;
  y: number;
  radius: number;
}

/** Turns a colour into the one to draw with, and knows the colour of ink. */
export interface Paint {
  (colour: string): string;
  ink: string;
}

type Draw = (r: number, paint: Paint) => string;

const dot = (x: number, y: number, r: number, fill: string, rest = ''): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${rest}/>`;

function face(r: number, paint: Paint, look: { blush: string; eyes: string; smile: number[] }) {
  const [width = 0, top = 0, depth = 0] = look.smile;
  return [
    ...[-1, 1].map((side) =>
      dot(side * r * 0.58, r * 0.42, r * 0.15, paint(look.blush), ' opacity="0.55"'),
    ),
    ...[-1, 1].map((side) => dot(side * r * 0.36, r * 0.1, r * 0.09, paint(look.eyes))),
    `<path d="M${-r * width} ${r * top} Q0 ${r * (top + depth)} ${r * width} ${r * top}" fill="none" stroke="${paint.ink}" stroke-width="${r * 0.085}" stroke-linecap="round"/>`,
  ].join('');
}

const TUFTS = [
  [-0.78, -0.62, 0.3],
  [-0.45, -0.92, 0.34],
  [0, -1.02, 0.36],
  [0.45, -0.92, 0.34],
  [0.78, -0.62, 0.3],
] as const;
const WISPS = [
  [-0.62, -1.02, -18],
  [-0.12, -1.26, -6],
  [0.36, -1.2, 14],
  [0.8, -0.9, 30],
] as const;

/** Short hair standing up, and round glasses. */
const tousled: Draw = (r, paint) => {
  const hair = paint(HEAD_COLOURS.hair[0]);
  const wisp = `M${-r * 0.16} ${r * 0.12} Q${-r * 0.05} ${-r * 0.3} ${r * 0.1} ${-r * 0.34} Q${r * 0.08} ${-r * 0.1} ${r * 0.18} ${r * 0.12}Z`;
  const lens = (side: number): string => dot(side * r * 0.36, r * 0.1, r * 0.27, 'none');
  return [
    dot(0, 0, r, paint(HEAD_COLOURS.skin[0])),
    `<path d="M${-r} ${-r * 0.2} Q${-r * 1.02} ${-r * 1.02} 0 ${-r * 1.03} Q${r * 1.02} ${-r * 1.02} ${r} ${-r * 0.2} Q${r * 0.6} ${-r * 0.66} 0 ${-r * 0.58} Q${-r * 0.6} ${-r * 0.66} ${-r} ${-r * 0.2}Z" fill="${hair}"/>`,
    ...TUFTS.map(([x, y, size]) => dot(x * r, y * r, size * r, hair)),
    ...WISPS.map(
      ([x, y, turn]) =>
        `<path transform="translate(${x * r} ${y * r}) rotate(${turn})" d="${wisp}" fill="${hair}"/>`,
    ),
    face(r, paint, { blush: HEAD_COLOURS.blush[0], eyes: paint.ink, smile: [0.34, 0.52, 0.32] }),
    `<g stroke="${paint(HEAD_COLOURS.frames)}" stroke-width="${r * 0.085}">${lens(-1)}${lens(1)}<path d="M${-r * 0.09} ${r * 0.08} H${r * 0.09}"/></g>`,
  ].join('');
};

/** Long hair in waves, down both sides. */
const wavy: Draw = (r, paint) => {
  const hair = paint(HEAD_COLOURS.hair[1]);
  const fall = (s: number): string =>
    `<path d="M${s * r * 0.2} ${-r * 1.12} Q${s * r * 1.15} ${-r * 1.2} ${s * r * 1.18} ${-r * 0.3} q${s * r * 0.22} ${r * 0.25} 0 ${r * 0.5} q${s * r * 0.24} ${r * 0.25} 0 ${r * 0.5} q${s * r * 0.2} ${r * 0.3} ${-s * r * 0.1} ${r * 0.55} L${s * r * 0.2} ${r * 1.1}Z" fill="${hair}"/>`;
  return [
    fall(1),
    fall(-1),
    `<rect x="${-r * 0.3}" y="${-r * 1.12}" width="${r * 0.6}" height="${r * 2.2}" fill="${hair}"/>`,
    dot(0, 0, r, paint(HEAD_COLOURS.skin[1])),
    `<path d="M${-r * 1.02} ${-r * 0.05} Q${-r} ${-r * 1.05} 0 ${-r * 1.04} Q${r} ${-r * 1.05} ${r * 1.02} ${-r * 0.05} Q${r * 0.75} ${-r * 0.6} ${r * 0.05} ${-r * 0.72} Q${-r * 0.7} ${-r * 0.6} ${-r * 1.02} ${-r * 0.05}Z" fill="${hair}"/>`,
    face(r, paint, { blush: HEAD_COLOURS.blush[1], eyes: paint.ink, smile: [0.36, 0.46, 0.4] }),
  ].join('');
};

const FLUFF = 14;
const FACE_IN_HOOD = 0.66;

/** A small face in a fluffy hood with two round ears. */
const hooded: Draw = (r, paint) => {
  const hood = paint(HEAD_COLOURS.hood);
  const shade = paint(HEAD_COLOURS.hoodShade);
  const inner = r * FACE_IN_HOOD;
  const fluff = Array.from({ length: FLUFF }, (_, index) => {
    const angle = (2 * Math.PI * index) / FLUFF;
    return dot(Math.cos(angle) * r * 0.93, Math.sin(angle) * r * 0.93, r * 0.25, hood);
  });
  const ear = (side: number): string =>
    dot(side * r * 0.78, -r * 0.82, r * 0.34, hood) +
    dot(side * r * 0.78, -r * 0.82, r * 0.17, shade);
  return [
    ear(1),
    ear(-1),
    ...fluff,
    dot(0, 0, r * 0.95, hood),
    dot(0, r * 0.1, inner * 1.1, shade),
    `<g transform="translate(0 ${r * 0.12})">`,
    dot(0, 0, inner, paint(HEAD_COLOURS.skin[2])),
    `<path d="M${-inner * 0.75} ${-inner * 0.66} Q0 ${-inner * 1.25} ${inner * 0.75} ${-inner * 0.66} Q${inner * 0.2} ${-inner * 0.5} ${-inner * 0.75} ${-inner * 0.66}Z" fill="${paint(HEAD_COLOURS.hair[2])}"/>`,
    face(inner, paint, {
      blush: HEAD_COLOURS.blush[2],
      eyes: HEAD_COLOURS.eyes,
      smile: [0.22, 0.5, 0.24],
    }),
    '</g>',
  ].join('');
};

const HEADS: Record<Face, Draw> = { tousled, wavy, hooded };

export function drawHead(kind: Face, { x, y, radius }: Head, paint: Paint): string {
  return `<g transform="translate(${x} ${y})">${HEADS[kind](radius, paint)}</g>`;
}
