/** Moves the clock the Worker sees, without waiting. Alarms are then run by hand. */
import { env } from 'cloudflare:workers';
import { runDurableObjectAlarm } from 'cloudflare:test';
import { vi } from 'vitest';
import { cookObject } from '../store/cooks.ts';

export function startClock() {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-03T12:00:00Z') });
}

/** Moves time on and lets the cook look at what is due. */
export async function passSeconds(cook: string, seconds: number) {
  vi.setSystemTime(Date.now() + seconds * 1000);
  await runDurableObjectAlarm(cookObject(env, cook));
}
