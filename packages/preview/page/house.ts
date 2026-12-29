/** Reports what the ovens and probes of an invented kitchen would, for as long as a cook runs. */
import type { CookState, CookStep } from '@cooking-assistant/core';
import invented from '../invented.json' with { type: 'json' };
import type { Ask } from './requests.ts';

const SECOND = 1_000;

/** Warms steadily from the room's temperature, and reaches target when the step is due to end. */
function warmth({ start, end }: CookStep, target: number, now: number): number {
  const [from, to] = [Date.parse(start), Date.parse(end)];
  const share = Math.min((now - from) / (to - from), 1);
  const { roomTemperature } = invented;
  return Number((roomTemperature + (target - roomTemperature) * share).toFixed(1));
}

export function readingsFor({ steps }: CookState, now: number): object[] {
  const at = new Date(now).toISOString();
  return steps
    .filter(({ status }) => status === 'under-way')
    .flatMap((step) => [
      ...(step.probes ?? []).map(({ number, target }) => ({
        ...{ source: `probe-${number}`, kind: 'core-temperature', at },
        value: warmth(step, target, now),
      })),
      ...(step.equipment?.endsWith('-oven') && step.setting
        ? [
            {
              ...{ source: step.equipment, kind: 'oven', state: 'on', at },
              ...{ setting: step.setting.mode, temperature: step.setting.temperature },
            },
          ]
        : []),
    ]);
}

async function report(device: Ask, house: Ask): Promise<void> {
  const active = await device<{ id: string } | undefined>('GET', '/cooks/active');
  if (!active) return;
  const cook = await device<CookState>('GET', `/cooks/${encodeURIComponent(active.id)}/state`);
  if (cook.mode !== 'home') return;
  await house('POST', '/ingest/readings', { v: 1, readings: readingsFor(cook, Date.now()) });
}

export function runHouse(device: Ask, house: Ask): void {
  const look = () => void report(device, house).catch(console.error);
  look();
  setInterval(look, invented.readingEverySeconds * SECOND);
}
