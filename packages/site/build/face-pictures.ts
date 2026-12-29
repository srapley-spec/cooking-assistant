/** Each head of the icon as a round picture of its own, for whoever is signed in. */
import { FACES, type Face } from '@cooking-assistant/core';
import { INK, tokenColour } from './app-icon.ts';
import { drawHead, type Paint } from './icon-heads.ts';
import type { DesignTokens } from './tokens-to-css.ts';

/** Half the picture's width, in units of a head's radius: room for the hair, the hood and its ears. */
const ROOM = 1.45;
const RADIUS = 100;
/** Hair stands higher above a head than anything hangs below it. */
const LOWERED = 0.08;

/** The ground is the light one in both themes, so that dark hair shows on a dark screen. */
function facePicture(tokens: DesignTokens, face: Face): string {
  const colour = (name: string): string => tokenColour(tokens, name, INK.theme);
  const paint: Paint = Object.assign((own: string) => own, { ink: colour(INK.token) });
  const half = RADIUS * ROOM;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-half} ${-half} ${2 * half} ${2 * half}">`,
    `<circle r="${half}" fill="${colour('surface-sunken')}"/>`,
    drawHead(face, { x: 0, y: RADIUS * LOWERED, radius: RADIUS }, paint),
    '</svg>',
  ].join('');
}

/** As addresses that hold the picture itself, so that it needs no request and works offline. */
export function facePictures(tokens: DesignTokens): Record<Face, string> {
  const address = (face: Face) =>
    `data:image/svg+xml,${encodeURIComponent(facePicture(tokens, face))}`;
  return Object.fromEntries(FACES.map((face) => [face, address(face)])) as Record<Face, string>;
}
