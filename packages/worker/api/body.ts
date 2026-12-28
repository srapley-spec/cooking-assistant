import type * as z from 'zod';
import limits from '../config/limits.json';
import { ApiError } from './api-error.ts';

async function readLimited(request: Request, maxBytes: number): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for (;;) {
    const chunk = (await reader.read()) as ReadableStreamReadResult<Uint8Array>;
    if (chunk.done) return text + decoder.decode();
    size += chunk.value.byteLength;
    if (size > maxBytes) throw new ApiError('invalid', 'That is too much to send.');
    text += decoder.decode(chunk.value, { stream: true });
  }
}

/** Reads and checks a body. An empty one counts as an empty object. */
export async function readBody(
  request: Request,
  shape: z.ZodType,
  maxBytes = limits.maxBodyBytes,
): Promise<unknown> {
  const text = await readLimited(request, maxBytes);
  let json: unknown;
  try {
    json = text === '' ? {} : JSON.parse(text);
  } catch {
    throw new ApiError('invalid', 'The body is not valid JSON.');
  }
  const result = shape.safeParse(json);
  if (result.success) return result.data;
  const details = result.error.issues.map(({ path, message }) => ({
    path: path.join('/'),
    message,
  }));
  const problems = details.map(({ path, message }) => `${path}: ${message}`);
  throw new ApiError('invalid', problems.join('; '), details);
}
