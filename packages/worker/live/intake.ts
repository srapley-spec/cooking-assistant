/** Everything that says how hot food is, from the house or a person, and what follows from it. */
import { ApiError } from '../api/api-error.ts';
import live from '../config/live.json';
import { assignProbe, type ProbeChoice } from './assign-probes.ts';
import { usableReadings } from './house.ts';
import { targetsReached, withTargets } from './probes.ts';
import { readOff, type Reading, type ReadingStore } from './readings.ts';
import type { LiveRecord } from './record.ts';
import { RequestLimit } from './request-limit.ts';
import { running, type RunningCook } from './running.ts';
import { keepReadings, placedAt } from './settling.ts';
import { now } from './time.ts';

/** Each gives the record as it then is. The cook object stores it. */
export class Intake {
  readonly #readings: ReadingStore;
  readonly #limit = new RequestLimit(live.ingest);

  constructor(readings: ReadingStore) {
    this.#readings = readings;
  }

  /** A temperature somebody read and typed in. */
  typed(record: LiveRecord, probe: number, value: number): LiveRecord {
    // After anything the house has sent, even from a clock a little ahead.
    const at = placedAt(this.#readings, probe, now());
    return this.#with(record, [readOff(probe, value, at)]);
  }

  /** What a probe reads from now on, in its new place, may already be enough. */
  placed(record: LiveRecord, choice: ProbeChoice): LiveRecord {
    const placed = (number: number) => placedAt(this.#readings, number, now());
    return this.#with(assignProbe(this.#at(record), choice, { now: now(), placed }), []);
  }

  /** Says as well whether any food got to its target with this. */
  fromHouse(before: LiveRecord, readings: Reading[]) {
    if (!this.#limit.allow()) throw new ApiError('rate-limited', 'Send readings less often.');
    const record = this.#with({ ...before, heardAt: now() }, usableReadings(readings, now()));
    return { record, isReached: targetsReached(record) > targetsReached(before) };
  }

  #at(record: LiveRecord): RunningCook {
    return running(record, this.#readings, now());
  }

  #with(record: LiveRecord, readings: Reading[]): LiveRecord {
    const kept = keepReadings(this.#at(record), readings, this.#readings);
    return withTargets(this.#at(kept), this.#readings, now());
  }
}
