export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** One value kept on this device between visits. A full or forbidden storage only means not kept. */
export class Kept<T> {
  private readonly storage: KeyValueStorage;
  private readonly key: string;

  constructor(storage: KeyValueStorage, key: string) {
    this.storage = storage;
    this.key = key;
  }

  read(): T | null {
    try {
      return JSON.parse(this.storage.getItem(this.key) ?? 'null') as T | null;
    } catch {
      return null;
    }
  }

  write(value: T): void {
    try {
      this.storage.setItem(this.key, JSON.stringify(value));
    } catch {
      this.clear();
    }
  }

  clear(): void {
    this.storage.removeItem(this.key);
  }
}
