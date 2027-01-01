import type { Kitchen } from '../types.ts';
import { capacityOf, settingsAgree } from './kitchen.ts';
import type { TimelineStep } from './types.ts';

export interface Slot {
  start: number;
  end: number;
}

/** What decides whether steps can share a piece of equipment. */
export type Booked = Pick<TimelineStep, 'id' | 'equipment' | 'setting'> &
  Partial<Pick<TimelineStep, 'kind'>>;

/** Something done by hand takes one of the people cooking for as long as it lasts. */
const byHand = ({ kind }: Booked): boolean => kind === 'action';

/** The most of these slots going on at any one moment of `slot`. */
function busiest(slot: Slot, others: readonly Slot[]): number {
  const moments = [slot.start, ...others.map(({ start }) => start)];
  return Math.max(
    ...moments.map(
      (moment) => others.filter(({ start, end }) => start <= moment && moment < end).length,
    ),
  );
}

const overlap = (one: Slot, other: Slot) => one.start < other.end && other.start < one.end;

/** Where every step placed so far is, and so what each piece of equipment is doing. */
export class Bookings {
  readonly #slots = new Map<string, Slot>();
  readonly #nodes = new Map<string, Booked>();
  readonly #kitchen: Kitchen;
  readonly #hands: number;

  /** `hands` is how many people are cooking. Left out, steps done by hand are never held apart. */
  constructor(kitchen: Kitchen, hands = Infinity) {
    this.#kitchen = kitchen;
    this.#hands = hands;
  }

  slot(id: string): Slot | undefined {
    return this.#slots.get(id);
  }

  /** Every moment at which something ends. */
  ends(): number[] {
    return [...new Set([...this.#slots.values()].map(({ end }) => end))];
  }

  place(node: Booked, slot: Slot): void {
    this.#nodes.set(node.id, node);
    this.#slots.set(node.id, slot);
  }

  #sharing(node: Booked, slot: Slot, ignoring: ReadonlySet<string>) {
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

  /** Whether somebody is free to do it at that time, if it is done by hand. */
  #hasHands(node: Booked, slot: Slot, ignoring: ReadonlySet<string>): boolean {
    if (!byHand(node) || this.#hands === Infinity) return true;
    const others = [...this.#nodes.values()]
      .filter((other) => byHand(other) && other.id !== node.id && !ignoring.has(other.id))
      .flatMap((other) => this.#slots.get(other.id) ?? [])
      .filter((booked) => overlap(slot, booked));
    return busiest(slot, others) < this.#hands;
  }

  /** Whether the step's equipment has room for it at that time, and somebody is free to do it. */
  hasRoom(node: Booked, slot: Slot, ignoring: ReadonlySet<string> = new Set()): boolean {
    if (!this.#hasHands(node, slot, ignoring)) return false;
    if (node.equipment === undefined) return true;
    const sharing = this.#sharing(node, slot, ignoring).map(({ booked }) => booked);
    return busiest(slot, sharing) < capacityOf(this.#kitchen, node.equipment);
  }

  /** Whether everything sharing the equipment at that time wants the same of it. */
  settingFits(node: Booked, slot: Slot, ignoring: ReadonlySet<string> = new Set()): boolean {
    if (node.equipment === undefined) return true;
    return this.#sharing(node, slot, ignoring).every(({ other }) =>
      settingsAgree(node.setting, other.setting),
    );
  }

  /** Room for it, and nothing sharing the equipment that wants something different of it. */
  fits(node: Booked, slot: Slot, ignoring: ReadonlySet<string>): boolean {
    return this.hasRoom(node, slot, ignoring) && this.settingFits(node, slot, ignoring);
  }

  /**
   * The latest the step can run, ending no later than `limit`, with room on its equipment and
   * somebody free to do it.
   */
  latest(node: Booked, limit: number, length: number): Slot {
    const ends = [...this.#slots.values()].map(({ start }) => start).filter((at) => at < limit);
    for (const end of [limit, ...ends.sort((a, b) => b - a)]) {
      const slot = { start: end - length, end };
      if (this.hasRoom(node, slot)) return slot;
    }
    return { start: limit - length, end: limit };
  }
}
