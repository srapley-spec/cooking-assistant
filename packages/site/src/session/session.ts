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

  /** The app keeps its own copy, to refresh alerts while the phone is locked and runs no page. */
  start(token: string): void {
    this.storage.setItem(TOKEN_KEY, token);
    void this.platform.setSession(token);
    this.token.set(token);
  }

  end(): void {
    this.storage.removeItem(TOKEN_KEY);
    void this.platform.setSession(null);
    this.token.set(null);
  }
}
