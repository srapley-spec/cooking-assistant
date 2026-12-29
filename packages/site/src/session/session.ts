import type { Platform } from '../platform/index.ts';
import { Store } from '../store.ts';

const TOKEN_KEY = 'device-token';

type TokenStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** This device's sign-in. The token never appears in an address or a log. */
export class Session {
  readonly token: Store<string | null>;
  private readonly storage: TokenStorage;
  private readonly platform: Pick<Platform, 'setSession'>;

  constructor(storage: TokenStorage, platform: Pick<Platform, 'setSession'>) {
    this.storage = storage;
    this.platform = platform;
    this.token = new Store(storage.getItem(TOKEN_KEY));
  }

  /**
   * Signs the device in from the next page on, and leaves this one as it is. For a way in that
   * works once, while the person still has something to answer here.
   *
   * The app keeps its own copy, to refresh alerts while the phone is locked and runs no page.
   */
  keep(token: string): void {
    this.storage.setItem(TOKEN_KEY, token);
    void this.platform.setSession(token);
  }

  start(token: string): void {
    this.keep(token);
    this.token.set(token);
  }

  /**
   * Run each time the page loads. An earlier hand-over may have failed, which would leave a locked
   * phone with no token, or with one that has been signed out.
   */
  handOver(): void {
    void this.platform.setSession(this.token.value);
  }

  end(): void {
    this.storage.removeItem(TOKEN_KEY);
    void this.platform.setSession(null);
    this.token.set(null);
  }
}
