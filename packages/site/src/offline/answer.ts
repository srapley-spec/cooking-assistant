/** Which requests the site can answer with no signal, and from where. No browser objects here. */

export interface Kept {
  match(path: string): Promise<Response | undefined>;
}

export type Policy = 'network-only' | 'kept-first' | 'network-first';

const API = '/api/';
/** The build puts a hash in these names, so one never changes. */
const HASHED = '/assets/';

/** The API is never answered from this device: an old answer about a live cook is a wrong one. */
export function policyFor(method: string, path: string): Policy {
  if (method !== 'GET' || path.startsWith(API)) return 'network-only';
  return path.startsWith(HASHED) ? 'kept-first' : 'network-first';
}

/** What was kept under this address, or under the same one written as a folder. */
async function find(kept: Kept, path: string): Promise<Response | undefined> {
  const names = [path, `${path}/`];
  for (const name of names) {
    const found = await kept.match(name);
    if (found) return found;
  }
  return undefined;
}

/**
 * `wait` ends when the network has had long enough. A connection that hangs is as bad as none, so
 * then what was kept is used, and the network is still waited for when nothing was.
 */
export async function answer(
  policy: Exclude<Policy, 'network-only'>,
  path: string,
  { kept, ask, wait }: { kept: Kept; ask: () => Promise<Response>; wait: () => Promise<void> },
): Promise<Response> {
  if (policy === 'kept-first') return (await find(kept, path)) ?? ask();
  const asked = ask();
  const soon = await Promise.race([asked, wait()]).catch(() => undefined);
  return soon ?? (await find(kept, path)) ?? asked;
}
