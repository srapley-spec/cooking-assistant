/** Asks the server inside the page for things, as this device or as the house. */
import type { Server } from '#server';

export type Ask = <T>(method: string, path: string, body?: object) => Promise<T>;

const NO_CONTENT = 204;

export function asker(server: Server, token?: string): Ask {
  return async <T>(method: string, path: string, body?: object): Promise<T> => {
    const response = await server.fetch(`/api/v1${path}`, {
      method,
      headers: token === undefined ? {} : { authorization: `Bearer ${token}` },
      ...(body && { body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new Error(`${method} ${path}: ${await response.text()}`);
    return (response.status === NO_CONTENT ? undefined : await response.json()) as T;
  };
}
