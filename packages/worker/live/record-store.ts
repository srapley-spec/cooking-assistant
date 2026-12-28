import { ApiError } from '../api/api-error.ts';
import type { LiveRecord } from './record.ts';

const RECORD = 'record';

/** Where one cook's record is kept, and what to say when it is not there or is over. */
export class RecordStore {
  readonly #kv: SyncKvStorage;

  constructor(kv: SyncKvStorage) {
    this.#kv = kv;
  }

  find(): LiveRecord | undefined {
    return this.#kv.get<LiveRecord>(RECORD);
  }

  read(): LiveRecord {
    const record = this.find();
    if (!record) throw new ApiError('not-found', 'There is no such cook.');
    return record;
  }

  /** The record of a cook that can still be changed. */
  running(): LiveRecord {
    const record = this.read();
    if (record.finishedAt) throw new ApiError('conflict', 'This cook has ended.');
    return record;
  }

  put(record: LiveRecord) {
    this.#kv.put(RECORD, record);
  }
}
