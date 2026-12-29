/** Maps values to places on a drawing. */
export type Scale = (value: number) => number;

export function linear([from, to]: [number, number], [start, end]: [number, number]): Scale {
  const size = to - from || 1;
  return (value) => Math.round((start + ((value - from) / size) * (end - start)) * 10) / 10;
}

/** The smallest of the steps that needs no more than `most` marks, or the largest there is. */
export function chooseStep(span: number, steps: readonly number[], most: number): number {
  return steps.find((step) => span / step <= most) ?? steps.at(-1) ?? span;
}

/** Every multiple of a step within a range. */
export function multiples([from, to]: [number, number], step: number): number[] {
  const first = Math.ceil(from / step);
  const length = Math.max(0, Math.floor(to / step) - first + 1);
  return Array.from({ length }, (_, index) => (first + index) * step);
}

/** Moves places apart so that no two are closer than `gap`, keeping their order. */
export function spread(places: number[], gap: number): number[] {
  const order = places.map((place, index) => ({ place, index })).sort((a, b) => a.place - b.place);
  let last = -Infinity;
  for (const item of order) {
    item.place = Math.max(item.place, last + gap);
    last = item.place;
  }
  return order.sort((a, b) => a.index - b.index).map(({ place }) => place);
}
