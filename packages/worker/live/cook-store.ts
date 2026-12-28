import type { LiveRecord } from './record.ts';
import type { RunningCook } from './running.ts';

const RECORD = 'record';
/** The steps a probe was holding back when phones were last told, in one line. */
const HELD = 'held';

/** What one cook keeps, apart from its readings and its alert log. */
export class CookStore {
  readonly #kv: SyncKvStorage;

  constructor(kv: SyncKvStorage) {
    this.#kv = kv;
  }

  read(): LiveRecord | undefined {
    return this.#kv.get<LiveRecord>(RECORD);
  }

  write(record: LiveRecord) {
    this.#kv.put(RECORD, record);
  }

  /** Whether a probe has begun or stopped holding steps back since this was last asked. */
  heldChanged({ times }: RunningCook): boolean {
    const held = [...times.held].sort().join('\n');
    if (held === (this.#kv.get<string>(HELD) ?? '')) return false;
    this.#kv.put(HELD, held);
    return true;
  }
}
