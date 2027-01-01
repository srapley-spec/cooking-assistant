/** Places steps on the clock, working back from the serve times. See `docs/timeline.md`. */
import { minutesToMs } from '../time.ts';
import type { Kitchen } from '../types.ts';
import { Bookings, type Slot } from './bookings.ts';
import { closeGap, type Line } from './slack.ts';
import { followersOf, type Followers, type Node } from './node.ts';

const lengthOf = (node: Node) => minutesToMs(node.minutes.planned);

class Placer {
  readonly #bookings: Bookings;
  readonly #followers: Followers;
  readonly #line: Line<Node>;

  constructor(nodes: readonly Node[], kitchen: Kitchen, cooks: number) {
    this.#bookings = new Bookings(kitchen, cooks);
    this.#followers = followersOf(nodes);
    this.#line = {
      bookings: this.#bookings,
      next: (node) => this.#next(node),
      isPinned: ({ dueMs }) => dueMs !== undefined,
    };
  }

  #slot(node: Node): Slot {
    const slot = this.#bookings.slot(node.id);
    if (!slot) throw new Error(`${node.id} has not been placed`);
    return slot;
  }

  #next(node: Node): readonly Node[] {
    return this.#followers.get(node.id) ?? [];
  }

  isReady(node: Node): boolean {
    return this.#next(node).every(({ id }) => this.#bookings.slot(id));
  }

  /** The latest a step can end: its own anchor, or the first step waiting for it, or serving. */
  limit(node: Node): number {
    const starts = this.#next(node).map((next) => this.#slot(next).start);
    const set = node.dueMs ?? (starts.length === 0 ? node.serveMs : Infinity);
    return Math.min(set, ...starts);
  }

  place(node: Node): Slot {
    const length = lengthOf(node);
    if (node.startMs !== undefined) {
      const slot = { start: node.startMs, end: node.startMs + length };
      this.#bookings.place(node, slot);
      return slot;
    }
    const slot = this.#bookings.latest(node, this.limit(node), length);
    this.#bookings.place(node, slot);
    closeGap(node, this.#line);
    return slot;
  }

  slotOf(node: Node): Slot {
    return this.#slot(node);
  }
}

/**
 * Latest first: of the steps whose followers are all placed, the one that would end last. No more
 * steps done by hand are placed at once than there are `cooks`: the one placed later goes earlier.
 */
export function placeSteps(
  nodes: readonly Node[],
  kitchen: Kitchen,
  cooks = Infinity,
): Map<string, Slot> {
  const placer = new Placer(nodes, kitchen, cooks);
  const waiting = new Set(nodes);
  // A row with a time of its own is where it is, so it goes first and the others go round it.
  for (const node of nodes.filter(({ startMs }) => startMs !== undefined)) {
    placer.place(node);
    waiting.delete(node);
  }
  while (waiting.size > 0) {
    const ready = [...waiting]
      .filter((node) => placer.isReady(node))
      .map((node) => ({ node, end: placer.limit(node), length: lengthOf(node) }));
    const [next] = ready.sort(
      (a, b) => b.end - a.end || a.length - b.length || b.node.order - a.node.order,
    );
    if (!next) throw new Error('Steps must be free of circles before they are placed');
    placer.place(next.node);
    waiting.delete(next.node);
  }
  return new Map(nodes.map((node) => [node.id, placer.slotOf(node)]));
}
