/** A simple limit on how often one caller may ask, held in the cook object's memory. */
export class RequestLimit {
  readonly #max: number;
  readonly #windowMs: number;
  #times: number[] = [];

  constructor({ maxRequests, windowSeconds }: { maxRequests: number; windowSeconds: number }) {
    this.#max = maxRequests;
    this.#windowMs = windowSeconds * 1000;
  }

  /** Counts this request. False when it is one too many. */
  allow(now = Date.now()): boolean {
    this.#times = this.#times.filter((time) => now - time < this.#windowMs);
    if (this.#times.length >= this.#max) return false;
    this.#times.push(now);
    return true;
  }
}
