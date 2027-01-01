/**
 * What a person's own assistant can do. Each tool calls the same code as the matching endpoint.
 * None confirms, deletes, reads a secret or reaches the house.
 */
import { McpServer } from '@modelcontextprotocol/server';
import voice from '../config/voice.json';
import type { Caller } from './answer.ts';
import { offerClosingTools } from './closing-tools.ts';
import { offerCookTools } from './cook-tools.ts';
import { offerDraftTools } from './draft-tools.ts';
import { offerNewRecipeTools } from './new-recipe-tools.ts';
import { offerReadingTools } from './reading-tools.ts';
import { offerRecipeTools } from './recipe-tools.ts';
import { offerSavingTools } from './saving-tools.ts';

export function voiceServer(caller: Caller): McpServer {
  const server = new McpServer(
    { name: voice.serverName, version: '1.0.0' },
    { instructions: voice.instructions },
  );
  offerCookTools(server, caller);
  offerReadingTools(server, caller);
  offerRecipeTools(server, caller);
  offerDraftTools(server, caller);
  offerNewRecipeTools(server, caller);
  offerSavingTools(server, caller);
  offerClosingTools(server, caller);
  return server;
}
