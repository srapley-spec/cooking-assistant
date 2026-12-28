import type { Kitchen } from '../types.ts';
import { capacityOf, settingsAgree } from './kitchen.ts';
import type { Node } from './node.ts';

export interface Slot {
  start: number;
  end: number;
}

const overlap = (one: Slot, other: Slot) => one.start < other.end && other.start < one.end;

/** Where every step placed so far is, and so what each piece of equipment is doing. */
export class Bookings {
  readonly #slots = new Map<string, Slot>();
  readonly #nodes = new Map<string, Node>();
  readonly #kitchen: Kitchen;

  constructor(kitchen: Kitchen) {
    this.#kitchen = kitchen;
  }

  slot(id: string): Slot | undefined {
    return this.#slots.get(id);
  }

  place(node: Node, slot: Slot): void {
    this.#nodes.set(node.id, node);
    this.#slots.set(node.id, slot);
  }

  #sharing(node: Node, slot: Slot, ignoring: ReadonlySet<string>) {
    return [...this.#nodes.values()].flatMap((other) => {
      const booked = this.#slots.get(other.id);
      const shares =
        booked &&
        other.id !== node.id &&
        !ignoring.has(other.id) &&
        other.equipment === node.equipment &&
        overlap(slot, booked);
      return shares ? [{ other, booked }] : [];
    });
  }

  /** Whether the step's equipment has room for it at that time. */
  hasRoom(node: Node, slot: Slot, ignoring: ReadonlySet<string> = new Set()): boolean {
    if (node.equipment === undefined) return true;
    const sharing = this.#sharing(node, slot, ignoring).map(({ booked }) => booked);
    const moments = [slot.start, ...sharing.map(({ start }) => start)];
    const busiest = Math.max(
      ...moments.map(
        (moment) => sharing.filter(({ start, end }) => start <= moment && moment < end).length,
      ),
    );
    return busiest < capacityOf(this.#kitchen, node.equipment);
  }

  /** Whether everything sharing the equipment at that time wants the same of it. */
  settingFits(node: Node, slot: Slot, ignoring: ReadonlySet<string> = new Set()): boolean {
    if (node.equipment === undefined) return true;
    return this.#sharing(node, slot, ignoring).every(({ other }) =>
      settingsAgree(node.setting, other.setting),
    );
  }

  /** The latest the step can run, ending no later than `limit`, with room on its equipment. */
  latest(node: Node, limit: number, length: number): Slot {
    const ends = [...this.#slots.values()].map(({ start }) => start).filter((at) => at < limit);
    for (const end of [limit, ...ends.sort((a, b) => b - a)]) {
      const slot = { start: end - length, end };
      if (this.hasRoom(node, slot)) return slot;
    }
    return { start: limit - length, end: limit };
  }
}
