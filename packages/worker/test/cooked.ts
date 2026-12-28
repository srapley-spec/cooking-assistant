/** A meal that was planned and then cooked, for tests of what comes after. */
import type { SavedPlan } from '@cooking-assistant/core';
import { vi } from 'vitest';
import { newPlan, privateClient, type PrivateClient } from './private.ts';

export interface CookedClient extends PrivateClient {
  plan: string;
  cook: string;
}

export async function planned(): Promise<PrivateClient & { plan: string }> {
  const client = await privateClient();
  const { plan } = await client.get<SavedPlan>('POST', '/plans', { plan: newPlan });
  return { ...client, plan: plan.id };
}

/** Starts the invented plan on its own day. Give the real clock back afterwards. */
export async function cooking(): Promise<CookedClient> {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2031-01-05T09:00:00Z') });
  const client = await planned();
  const { plan } = client;
  const { id } = await client.get<{ id: string }>('POST', '/cooks', { plan, mode: 'home' });
  return { ...client, cook: id };
}
