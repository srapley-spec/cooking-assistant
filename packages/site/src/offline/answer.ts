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

export async function answer(
  policy: Exclude<Policy, 'network-only'>,
  path: string,
  { kept, ask }: { kept: Kept; ask: () => Promise<Response> },
): Promise<Response> {
  if (policy === 'kept-first') return (await find(kept, path)) ?? ask();
  try {
    return await ask();
  } catch (cause) {
    const found = await find(kept, path);
    if (found) return found;
    throw cause;
  }
}
