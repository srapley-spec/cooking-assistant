import type * as z from 'zod';
import type { Env } from '../env.ts';
import type { Device } from '../store/devices.ts';

/**
 * Who may call an endpoint. Every route has to name one, so none can be left open by accident.
 * - `device`: a signed-in phone, iPad or HomeView.
 * - `house`: Home Assistant, with its own secret, on its four endpoints only.
 * - `code`: anyone, because the handler checks the household code itself.
 * - `passkey`: anyone, because the handler checks the passkey itself.
 * - `invite`: anyone, because the handler checks the invite itself.
 * - `ticket`: anyone, because the cook object checks the one-use ticket itself.
 */
export type Access = 'device' | 'house' | 'code' | 'passkey' | 'invite' | 'ticket';

export interface Call<Body> {
  request: Request;
  env: Env;
  param: (name: string) => string;
  body: Body;
  /** The caller. Only `device` routes may ask. */
  device: Device;
}

export interface Route {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Below /api/v1, with `:name` for a part that varies. */
  path: string;
  access: Access;
  shape?: z.ZodType;
  /** For a body that may be larger than usual, such as one with a photo. */
  maxBodyBytes?: number;
  handle: (call: Call<never>) => Promise<Response>;
}

/** Ties a route's body type to its shape. */
export function route<Shape extends z.ZodType>(
  definition: Omit<Route, 'handle' | 'shape'> & {
    shape?: Shape;
    handle: (call: Call<z.infer<Shape>>) => Promise<Response>;
  },
): Route {
  return definition;
}

/** The varying parts of the address if it matches, or null. */
export function matchPath(pattern: string, path: string): Map<string, string> | null {
  const wanted = pattern.split('/');
  const given = path.split('/');
  if (wanted.length !== given.length) return null;
  const params = new Map<string, string>();
  for (const [index, part] of wanted.entries()) {
    const actual = given[index] ?? '';
    if (!part.startsWith(':')) {
      if (part !== actual) return null;
    } else {
      const value = decode(actual);
      if (!value) return null;
      params.set(part.slice(1), value);
    }
  }
  return params;
}

function decode(part: string): string | null {
  try {
    return decodeURIComponent(part);
  } catch {
    return null;
  }
}
