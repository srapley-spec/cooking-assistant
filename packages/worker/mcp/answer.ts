/** How every tool answers, and how each one is registered. */
import type { Problem } from '@cooking-assistant/core';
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

const formatDetail = ({ path, message }: Problem) => `${path}: ${message}`;

/** Offers a tool. A refusal is told to the assistant in words. */
export function offer<Shape extends z.ZodObject>(
  server: McpServer,
  name: string,
  { run, inputSchema, ...details }: Tool<Shape>,
) {
  const shape: z.ZodObject = inputSchema;
  server.registerTool(name, { ...details, inputSchema: shape }, async (request) => {
    try {
      // The server has already checked the request against this shape.
      return await run(request as z.infer<Shape>);
    } catch (thrown) {
      if (!(thrown instanceof ApiError)) throw thrown;
      const { message, details } = thrown;
      return { ...say([message, ...details.map(formatDetail)].join('\n')), isError: true };
    }
  });
}
