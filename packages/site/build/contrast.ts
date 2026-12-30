/** How far apart two colours are for reading, from 1 (the same) to 21 (black on white), as WCAG works it out. */

const CHANNELS = [1, 3, 5] as const;
/** How bright each of red, green and blue looks (Rec. 709). */
const WEIGHTS = [0.2126, 0.7152, 0.0722] as const;

function luminance(colour: string): number {
  return CHANNELS.reduce((sum, start, index) => {
    const share = Number.parseInt(colour.slice(start, start + 2), 16) / 255;
    const linear = share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    return sum + linear * (WEIGHTS[index] ?? 0);
  }, 0);
}

/** For colours written as # and six figures, which is how every token is written. */
export function contrast(one: string, other: string): number {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}
