/** Places steps on the clock, working back from the serve times. See `docs/timeline.md`. */
import { minutesToMs } from '../time.ts';
import type { Kitchen } from '../types.ts';
import { Bookings, type Slot } from './bookings.ts';
import { followersOf, type Followers, type Node } from './node.ts';

const lengthOf = (node: Node) => minutesToMs(node.minutes.planned);

class Placer {
  readonly #bookings: Bookings;
  readonly #followers: Followers;

  constructor(nodes: readonly Node[], kitchen: Kitchen) {
    this.#bookings = new Bookings(kitchen);
    this.#followers = followersOf(nodes);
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
    this.#closeGap(node);
    return slot;
  }

  slotOf(node: Node): Slot {
    return this.#slot(node);
  }

  /** The steps that start soonest after this one: the ones a gap is measured to. */
  #soonest(node: Node): { nodes: Node[]; gap: number } {
    const next = this.#next(node);
    const start = Math.min(...next.map((other) => this.#slot(other).start));
    return {
      nodes: next.filter((other) => this.#slot(other).start === start),
      gap: next.length === 0 ? 0 : start - this.#slot(node).end,
    };
  }

  /** A step that had to move earlier leaves a gap. Let a hold further on take it up if one can. */
  #closeGap(node: Node): void {
    const { nodes, gap } = this.#soonest(node);
    if (gap <= 0) return;
    const moving = new Set([node.id]);
    const by = Math.min(gap, ...nodes.map((next) => this.#slack(next, gap, moving)));
    if (by > 0) for (const next of nodes) this.#bringForward(next, by);
  }

  /** How much earlier a step can start, up to `by`, with a hold taking up all of it. */
  #slack(node: Node, by: number, moving: ReadonlySet<string>): number {
    const { start, end } = this.#slot(node);
    const most = Math.min(by, this.#waitRoom(node, moving));
    if (most <= 0) return 0;
    if (node.kind === 'hold') {
      const longest = minutesToMs(node.maxMinutes ?? Infinity);
      const stretch = Math.min(most, longest - (end - start));
      return this.#fits(node, { start: start - stretch, end }, moving) ? stretch : 0;
    }
    const { nodes, gap } = this.#soonest(node);
    const isPinned = node.dueMs !== undefined || node.startMs !== undefined;
    if (isPinned || nodes.length === 0 || gap > 0) return 0;
    const also = new Set([...moving, node.id]);
    const shift = Math.min(most, ...nodes.map((next) => this.#slack(next, most, also)));
    return this.#fits(node, { start: start - shift, end: end - shift }, moving) ? shift : 0;
  }

  /** How much earlier a step can start before it meets something else it waits for. */
  #waitRoom(node: Node, moving: ReadonlySet<string>): number {
    const { start } = this.#slot(node);
    const ends = node.after
      .filter((id) => !moving.has(id))
      .flatMap((id) => this.#bookings.slot(id)?.end ?? []);
    return start - Math.max(-Infinity, ...ends);
  }

  #fits(node: Node, slot: Slot, moving: ReadonlySet<string>): boolean {
    return (
      this.#bookings.hasRoom(node, slot, moving) && this.#bookings.settingFits(node, slot, moving)
    );
  }

  #bringForward(node: Node, by: number): void {
    const { start, end } = this.#slot(node);
    if (node.kind === 'hold') {
      this.#bookings.place(node, { start: start - by, end });
      return;
    }
    const { nodes } = this.#soonest(node);
    this.#bookings.place(node, { start: start - by, end: end - by });
    for (const next of nodes) this.#bringForward(next, by);
  }
}

/** Latest first: of the steps whose followers are all placed, the one that would end last. */
export function placeSteps(nodes: readonly Node[], kitchen: Kitchen): Map<string, Slot> {
  const placer = new Placer(nodes, kitchen);
  const waiting = new Set(nodes);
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
