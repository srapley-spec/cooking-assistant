/** Changes to one saved document, shown at once and saved one after another. */
export interface Revised<T> {
  revision: number;
  value: T;
}

export interface Drawn<T> extends Revised<T> {
  /**
   * Goes up each time the document is read again. A form filled in from an older reading has to
   * start again, or its next save would put back what someone else changed.
   */
  reading: number;
}

type Change<T> = (value: T) => T;
type Show<T> = (document: Drawn<T>) => void;

/**
 * Each change is made to the newest answer, so a second tap while the first is being saved is
 * neither lost nor refused. When one fails, those after it were made to something that never was,
 * so they go with it.
 */
export class EditQueue<T> {
  private saved: Drawn<T> | undefined;
  private waiting: Change<T>[] = [];
  private last: Promise<unknown> = Promise.resolve();
  private readonly write: (next: Revised<T>) => Promise<Revised<T>>;

  constructor(write: (next: Revised<T>) => Promise<Revised<T>>) {
    this.write = write;
  }

  /** Takes in what the Worker has now. */
  read(saved: Revised<T>): Drawn<T> {
    this.saved = { ...saved, reading: (this.saved?.reading ?? 0) + 1 };
    return this.saved;
  }

  get isIdle(): boolean {
    return this.waiting.length === 0;
  }

  /**
   * `show` draws the document with every change made so far, saved or not. Fails as the save does,
   * and answers false when a save before it failed.
   */
  add(change: Change<T>, show: Show<T>): Promise<boolean> {
    this.waiting.push(change);
    this.draw(show);
    const done = this.last.then(() => this.save(change, show));
    this.last = done.catch(() => undefined);
    return done;
  }

  private draw(show: Show<T>): void {
    if (!this.saved) return;
    show({ ...this.saved, value: this.waiting.reduce((all, to) => to(all), this.saved.value) });
  }

  private async save(change: Change<T>, show: Show<T>): Promise<boolean> {
    if (!this.saved || !this.waiting.includes(change)) return false;
    try {
      const { revision, value } = this.saved;
      const saved = await this.write({ revision, value: change(value) });
      this.saved = { ...saved, reading: this.saved.reading };
      this.waiting = this.waiting.slice(1);
      return true;
    } catch (error) {
      this.waiting = [];
      throw error;
    } finally {
      this.draw(show);
    }
  }
}
