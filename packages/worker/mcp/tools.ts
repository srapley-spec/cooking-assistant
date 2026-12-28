/**
 * What a person's own assistant can do. Each tool calls the same cook object as the matching
 * endpoint. None confirms, deletes, reads a secret or reaches the house.
 */
import { McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import { ApiError } from '../api/api-error.ts';
import { timer } from '../api/shapes.ts';
import voice from '../config/voice.json';
import type { Env } from '../env.ts';
import type { CookObject } from '../live/cook-object.ts';
import { unwrap } from '../live/outcome.ts';
import { activeCook, cookObject } from '../store/cooks.ts';
import { describeCook } from './describe.ts';

type Cook = DurableObjectStub<CookObject>;
const NOTHING = 'Nothing is being cooked at the moment.';

const say = (text: string, data?: object): CallToolResult => ({
  content: [{ type: 'text', text }, ...(data ? [asText(data)] : [])],
});
const asText = (data: object) => ({ type: 'text' as const, text: JSON.stringify(data) });

/** Runs a tool on the cook in progress. A refusal is told to the assistant in words. */
async function withCook(
  env: Env,
  work: (cook: Cook) => Promise<CallToolResult>,
): Promise<CallToolResult> {
  try {
    const cook = await activeCook(env);
    return cook ? await work(cookObject(env, cook.id)) : say(NOTHING);
  } catch (thrown) {
    if (thrown instanceof ApiError) return { ...say(thrown.message), isError: true };
    throw thrown;
  }
}

export function voiceServer(env: Env): McpServer {
  const server = new McpServer(
    { name: voice.serverName, version: '1.0.0' },
    { instructions: voice.instructions },
  );
  server.registerTool(
    'get_cook_state',
    {
      title: 'See the cook',
      description:
        'What is happening in the kitchen right now: steps nobody has confirmed, what to do now, ' +
        'what is under way and when it ends, what is next, and the temperatures.',
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () =>
      withCook(env, async (cook) => {
        const state = unwrap(await cook.state());
        return say(describeCook(state), state);
      }),
  );
  server.registerTool(
    'start_timer',
    {
      title: 'Start a timer',
      description:
        'Starts a timer on every device in the kitchen. Only when the person asks for one. ' +
        'The text says what to do when it ends, for example "Take the peas off the heat".',
      inputSchema: timer,
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    (request) =>
      withCook(env, async (cook) => {
        const added = unwrap(await cook.addTimer({ ...request, actor: 'assistant' }));
        return say(`Started: ${request.text}, ${request.minutes} minutes.`, added.timer);
      }),
  );
  return server;
}
