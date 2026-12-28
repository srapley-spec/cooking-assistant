/** How every tool answers, and how each one is registered. */
import type { CallToolResult, McpServer, ToolAnnotations } from '@modelcontextprotocol/server';
import type * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';

/** Who the assistant is helping. Always from the sign-in, never from what the assistant says. */
export interface Caller {
  env: Env;
  person: string;
}

interface Tool<Shape extends z.ZodObject> {
  title: string;
  description: string;
  inputSchema: Shape;
  annotations: ToolAnnotations;
  run: (request: z.infer<Shape>) => Promise<CallToolResult>;
}

export const READS: ToolAnnotations = { readOnlyHint: true, openWorldHint: false };
/** It changes something, but nothing that cannot be put back. */
export const CHANGES: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: false,
};

const asText = (text: string) => ({ type: 'text' as const, text });

/** Words to read aloud first, then the same thing as data. */
export const say = (text: string, data?: object): CallToolResult => ({
  content: [asText(text), ...(data ? [asText(JSON.stringify(data))] : [])],
});

/** Offers a tool. A refusal is told to the assistant in words. */
export function offer<Shape extends z.ZodObject>(
  server: McpServer,
  name: string,
  { run, ...details }: Tool<Shape>,
) {
  server.registerTool(name, details, async (request: z.infer<Shape>) => {
    try {
      return await run(request);
    } catch (thrown) {
      if (thrown instanceof ApiError) return { ...say(thrown.message), isError: true };
      throw thrown;
    }
  });
}
